/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeFalse;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Instant;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** A watched folder may be read-only, e.g. mounted into a container with {@code :ro}. */
class WatchFolderReadOnlyTest {

	@TempDir
	Path folder;

	@Test
	void readOnlyFilesCountOnceTheyAreAFewSecondsOld() throws Exception {
		Path ride = Files.writeString(folder.resolve("ride.gpx"), "<gpx/>");
		assertThat(ride.toFile().setWritable(false)).isTrue();
		assumeFalse(Files.isWritable(ride), "running as root, which may write everything");
		try {
			assertThat(WatchFolderScanService.isFullyWritten(ride)).isFalse(); // may still grow
		} finally {
			ride.toFile().setWritable(true);
		}
		Files.setLastModifiedTime(ride, FileTime.from(Instant.now().minusSeconds(60)));
		ride.toFile().setWritable(false);
		assertThat(WatchFolderScanService.isFullyWritten(ride)).isTrue();
		ride.toFile().setWritable(true);
	}

	@Test
	void emptyFilesAreSkipped() throws Exception {
		assertThat(WatchFolderScanService.isFullyWritten(Files.createFile(folder.resolve("new.fit")))).isFalse();
	}
}
