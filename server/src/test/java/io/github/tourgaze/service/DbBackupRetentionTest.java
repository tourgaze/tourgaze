/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import io.github.tourgaze.config.BackupFiles;

/** Which database snapshots the rotation deletes. */
class DbBackupRetentionTest {

	private static final LocalDateTime NOW = LocalDateTime.of(2026, 9, 13, 21, 0);

	/**
	 * 90 days, everything from the last 3, at least 3. Stamps newest first, as the
	 * service lists them.
	 */
	private static List<String> deleted(String... stamps) {
		List<Path> backups = Arrays.stream(stamps).map(s -> Path.of("tourgaze-db-startup-" + s + ".zip")).toList();
		return DbBackupService.selectForDeletion(backups, NOW, 90, 3, 3).stream()
				.map(p -> p.getFileName().toString().replaceAll("tourgaze-db-startup-|\\.zip", "")).toList();
	}

	@Test
	void aBurstOfRestartsDoesNotEvictHistory() {
		// "Newest 5" used to throw August away here; now only the older of two on 10
		// September goes.
		assertThat(deleted("2026-09-13_20-41-39", "2026-09-13_20-39-59", "2026-09-13_19-49-27",
				"2026-09-13_18-45-16", "2026-09-13_17-10-35", "2026-09-10_10-00-00", "2026-09-10_09-00-00",
				"2026-08-04_13-33-00"))
				.containsExactly("2026-09-10_09-00-00");
	}

	@Test
	void olderThanRetentionIsDeletedEvenAsTheOnlyOneOfItsDay() {
		assertThat(deleted("2026-09-13_20-41-39", "2026-09-13_20-39-59", "2026-09-13_19-49-27",
				"2026-07-01_04-00-00", "2026-01-05_04-00-00"))
				.containsExactly("2026-01-05_04-00-00");
	}

	@Test
	void aRarelyStartedAppAlwaysKeepsSomethingToRestore() {
		assertThat(deleted("2024-05-01_10-00-00", "2023-05-01_10-00-00", "2022-05-01_10-00-00")).isEmpty();
	}

	@Test
	void ageComesFromTheNameAndOnlyFallsBackToTheFileTime(@TempDir Path dir) throws Exception {
		// A cloud client that re-downloads a backup rewrites mtime; retention must not
		// be fooled.
		assertThat(BackupFiles.takenAt(Path.of("tourgaze-db-startup-2026-08-04_13-33-00.zip")))
				.isEqualTo(LocalDateTime.of(2026, 8, 4, 13, 33));

		Path renamed = Files.createFile(dir.resolve("tourgaze-db-startup-copy.zip"));
		Instant mtime = Instant.ofEpochSecond(1_600_000_000);
		Files.setLastModifiedTime(renamed, FileTime.from(mtime));
		assertThat(BackupFiles.takenAt(renamed)).isEqualTo(LocalDateTime.ofInstant(mtime, ZoneId.systemDefault()));
	}
}
