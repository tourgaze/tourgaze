/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.config;

import java.io.BufferedOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.zip.Deflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.beans.factory.config.ConfigurableListableBeanFactory;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.context.EnvironmentAware;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * The startup backup ({@code app.backup.on-startup}), taken from the database
 * file <em>before</em> H2 opens it, so it holds the state before this start:
 * before H2's repair of an uncleanly closed file and before Flyway's
 * migrations. (matros StartupSnapshot pattern.)
 *
 * <p>
 * Why before the open: when H2's repair falls back to an older state (see
 * {@link DatabaseGeneration}), it rewrites the file within seconds. A backup
 * made after the open, as {@code BACKUP TO} must be, can only capture the
 * result.
 *
 * <p>
 * Two steps, so the start doesn't wait for compression: before the open the
 * file is copied next to the database ({@code tourgaze.mv.db.before-open}).
 * After a successful start {@link #publish} zips that copy into
 * {@code db-backup/}, in the format {@code BACKUP TO} writes, and deletes it.
 * When the start is refused, {@link #onRefused} keeps it as an incident backup
 * instead: the file as it was, possibly with data newer than the last backup.
 *
 * <p>
 * A {@link BeanFactoryPostProcessor} because those run before any bean is
 * created, so before anything can open a connection.
 */
@Component
public class StartupSnapshot implements BeanFactoryPostProcessor, EnvironmentAware {

	private static final Logger log = LoggerFactory.getLogger(StartupSnapshot.class);

	private static final String COPY_SUFFIX = ".before-open";

	/**
	 * This start's copy, waiting to be published (or kept, if the start is
	 * refused).
	 */
	private record Copy(Path file, Path backupDir, LocalDateTime takenAt) {
	}

	private Environment environment;
	private volatile Copy pending;

	@Override
	public void setEnvironment(Environment environment) {
		this.environment = environment;
	}

	@Override
	public void postProcessBeanFactory(ConfigurableListableBeanFactory beanFactory) {
		if (!environment.getProperty("app.backup.on-startup", Boolean.class, true))
			return;
		Path database = DatabaseGeneration.databaseFile(environment.getProperty("spring.datasource.url"));
		if (database != null)
			take(database, backupDir(Binder.get(environment).bindOrCreate("tourgaze", AppConfig.class)));
	}

	/**
	 * Same folder as {@code StorageService#dbBackupDir}, which doesn't exist as a
	 * bean this early.
	 */
	static Path backupDir(AppConfig config) {
		return Path.of(config.getRepositoryDir()).resolve("db-backup").toAbsolutePath();
	}

	static Path copyOf(Path database) {
		return database.resolveSibling(database.getFileName() + COPY_SUFFIX);
	}

	/**
	 * Copies {@code database} next to itself. Never throws: a missing backup must
	 * not stop the start.
	 */
	void take(Path database, Path backupDir) {
		pending = null;
		if (!Files.isRegularFile(database))
			return; // first start: nothing there yet
		Path target = copyOf(database);
		Path tmp = target.resolveSibling(target.getFileName() + ".tmp");
		long started = System.nanoTime();
		try {
			Files.copy(database, tmp, StandardCopyOption.REPLACE_EXISTING);
			Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING);
			pending = new Copy(target, backupDir, LocalDateTime.now());
			log.info("[Backup] Copied {} ({} KB) before opening it, {} ms", database.getFileName(),
					Files.size(target) / 1024, (System.nanoTime() - started) / 1_000_000);
		} catch (IOException e) {
			// e.g. another process holds the file (it will not open for us either)
			log.warn("[Backup] Could not copy {} before opening it: {}", database, e.getMessage());
			deleteQuietly(tmp);
		}
	}

	/**
	 * After a successful start: zip this start's copy into the backup folder as the
	 * startup backup.
	 */
	public Optional<Path> publish() {
		Copy copy = pending;
		pending = null;
		if (copy == null || !Files.isRegularFile(copy.file()))
			return Optional.empty();
		try {
			return Optional.of(zip(copy, BackupFiles.STARTUP));
		} catch (IOException e) {
			log.error("[Backup] Startup backup failed: {}", e.getMessage());
			return Optional.empty();
		} finally {
			deleteQuietly(copy.file());
		}
	}

	/**
	 * The start was refused: keep this start's copy as an incident backup. Only the
	 * first refused start of a series holds the file as it was before H2 rewrote
	 * it; later attempts copy the already rewritten file, so their copy is dropped
	 * while an incident backup made since {@code marker} was last written (the last
	 * good save point) exists.
	 *
	 * @return the incident backup (this one or the first of the series), or null
	 */
	Path onRefused(Path marker) {
		Copy copy = pending;
		pending = null;
		if (copy == null)
			return null;
		try {
			// Backup names have whole seconds: compare at that resolution
			LocalDateTime lastGood = marker != null && Files.isRegularFile(marker)
					? LocalDateTime.ofInstant(Files.getLastModifiedTime(marker).toInstant(), ZoneId.systemDefault())
							.truncatedTo(ChronoUnit.SECONDS)
					: LocalDateTime.MIN;
			Optional<Path> earlier = BackupFiles.newestFirst(copy.backupDir(), BackupFiles.INCIDENT).stream()
					.findFirst()
					.filter(p -> !BackupFiles.takenAt(p).isBefore(lastGood));
			if (earlier.isPresent())
				return earlier.get();
			Path zip = zip(copy, BackupFiles.INCIDENT);
			log.warn("[Backup] Kept the database file as it was before this start: {}", zip);
			return zip;
		} catch (IOException e) {
			log.warn("[Backup] Could not keep {}: {}", copy.file(), e.getMessage());
			return null;
		} finally {
			deleteQuietly(copy.file());
		}
	}

	private static Path zip(Copy copy, String type) throws IOException {
		Files.createDirectories(copy.backupDir());
		String name = BackupFiles.name(type, copy.takenAt());
		Path target = copy.backupDir().resolve(name);
		Path tmp = copy.backupDir().resolve(name + ".tmp");
		// Same layout as H2's BACKUP TO: one entry named like the database file, so
		// restoring is the same for every backup
		String fileName = copy.file().getFileName().toString();
		String entry = fileName.substring(0, fileName.length() - COPY_SUFFIX.length());
		try (OutputStream out = new BufferedOutputStream(Files.newOutputStream(tmp), 1 << 16);
				ZipOutputStream zip = new ZipOutputStream(out)) {
			zip.setLevel(Deflater.BEST_SPEED);
			zip.putNextEntry(new ZipEntry(entry));
			Files.copy(copy.file(), zip);
			zip.closeEntry();
		} catch (IOException e) {
			deleteQuietly(tmp);
			throw e;
		}
		Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING);
		return target;
	}

	private static void deleteQuietly(Path file) {
		try {
			Files.deleteIfExists(file);
		} catch (IOException e) {
			// best effort
		}
	}
}
