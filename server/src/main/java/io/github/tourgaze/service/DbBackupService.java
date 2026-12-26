/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import io.github.tourgaze.config.BackupFiles;
import io.github.tourgaze.config.StartupSnapshot;
import io.github.tourgaze.store.StorageService;

/**
 * H2 snapshots: one per start (the state before that start, see
 * {@link StartupSnapshot}) and a nightly one via the online
 * {@code BACKUP TO '<zip>'} command. Zips land in
 * {@link StorageService#dbBackupDir()} (under repositoryDir), so they sync to
 * the cloud for off-machine recovery while the live DB file stays local.
 * (matros H2BackupService pattern.)
 *
 * <p>
 * Retention goes by date, not by a number of files. Every start writes a
 * snapshot, so with a count an evening of restarts evicts all history within
 * minutes — exactly when yesterday's copy is the one you need.
 */
@Service
public class DbBackupService {

	private static final Logger log = LoggerFactory.getLogger(DbBackupService.class);

	private final JdbcTemplate jdbc;
	private final StorageService storage;
	private final StartupSnapshot startupSnapshot;
	private final boolean backupOnStartup;
	private final int retentionDays;
	private final int keepAllDays;
	private final int minKeep;

	public DbBackupService(JdbcTemplate jdbc, StorageService storage, StartupSnapshot startupSnapshot,
			@Value("${app.backup.on-startup:true}") boolean backupOnStartup,
			@Value("${app.backup.retention-days:90}") int retentionDays,
			@Value("${app.backup.keep-all-days:3}") int keepAllDays,
			@Value("${app.backup.min-keep:10}") int minKeep) {
		this.jdbc = jdbc;
		this.storage = storage;
		this.startupSnapshot = startupSnapshot;
		this.backupOnStartup = backupOnStartup;
		this.retentionDays = retentionDays;
		this.keepAllDays = keepAllDays;
		this.minKeep = minKeep;
	}

	/**
	 * Zip the copy {@link StartupSnapshot} took before H2 opened the file, now that
	 * the start succeeded. Only when there is none (first start, or the
	 * copy failed) a {@code BACKUP TO} of the open database stands in. Async so it never delays
	 * readiness.
	 */
	@Async
	@EventListener(ApplicationReadyEvent.class)
	public void onStartup() {
		if (backupOnStartup) {
			var published = startupSnapshot.publish();
			published.ifPresent(zip -> log.info("[Backup] Startup DB snapshot written: {}", zip.getFileName()));
			if (published.isPresent() || createBackup(BackupFiles.STARTUP))
				cleanupOldBackups(BackupFiles.STARTUP);
		}
		// Left by refused starts (StartupSnapshot#onRefused); same retention as the
		// rest
		cleanupOldBackups(BackupFiles.INCIDENT);
	}

	@Scheduled(cron = "${tourgaze.backup.daily-cron:0 0 3 * * ?}")
	public void performDailyBackup() {
		log.info("[Backup] Creating nightly DB snapshot…");
		if (createBackup(BackupFiles.DAILY))
			cleanupOldBackups(BackupFiles.DAILY);
	}

	private boolean createBackup(String type) {
		try {
			Path dir = storage.dbBackupDir();
			Files.createDirectories(dir);
			Path target = dir.resolve(BackupFiles.name(type, LocalDateTime.now()));
			// H2 online backup — forward slashes so the path is valid inside the SQL
			// string literal on Windows too.
			jdbc.execute("BACKUP TO '" + target.toAbsolutePath().toString().replace("\\", "/") + "'");
			log.info("[Backup] DB snapshot written: {}", target.getFileName());
			return true;
		} catch (Exception e) {
			log.error("[Backup] DB backup failed (disk full or DB locked?): {}", e.getMessage());
			return false;
		}
	}

	private void cleanupOldBackups(String type) {
		try {
			List<Path> backups = BackupFiles.newestFirst(storage.dbBackupDir(), type);
			for (Path old : selectForDeletion(backups, LocalDateTime.now(), retentionDays, keepAllDays, minKeep)) {
				Files.deleteIfExists(old);
				log.info("[Backup] Rotated old snapshot {}", old.getFileName());
			}
		} catch (IOException e) {
			log.warn("[Backup] Cleanup failed: {}", e.getMessage());
		}
	}

	/**
	 * Which of {@code backups} (one type, newest first) may go. A snapshot survives
	 * when any of these holds: it is among the newest {@code minKeep}, however old;
	 * it is younger than {@code keepAllDays}; or it is the newest of its day and
	 * within {@code retentionDays}. So a day of restarts costs one slot, not one
	 * per
	 * restart, and history thins out with age instead of being pushed off the end.
	 */
	static List<Path> selectForDeletion(List<Path> backups, LocalDateTime now, int retentionDays, int keepAllDays,
			int minKeep) {
		List<Path> doomed = new ArrayList<>();
		Set<LocalDate> daysKept = new HashSet<>();
		for (int i = 0; i < backups.size(); i++) {
			Path backup = backups.get(i);
			LocalDateTime taken = BackupFiles.takenAt(backup);
			boolean alwaysKept = i < minKeep || taken.isAfter(now.minusDays(keepAllDays));
			boolean expired = taken.isBefore(now.minusDays(retentionDays));
			if (alwaysKept)
				daysKept.add(taken.toLocalDate());
			else if (expired || !daysKept.add(taken.toLocalDate()))
				doomed.add(backup);
		}
		return doomed;
	}
}
