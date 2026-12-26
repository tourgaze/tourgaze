/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.config;

import java.io.IOException;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.Optional;
import java.util.stream.Stream;

/** Where the database snapshots are, so a refusal to start can say what to restore. */
record BackupHint(Path backupDir, Path databaseFile) {

	/** Never an incident backup: that is the very file the refused start found. */
	Optional<Path> newest() {
		return Stream.of(BackupFiles.STARTUP, BackupFiles.DAILY)
				.flatMap(type -> newestOf(type).stream())
				.max(Comparator.comparing(BackupFiles::takenAt));
	}

	private Optional<Path> newestOf(String type) {
		try {
			return BackupFiles.newestFirst(backupDir, type).stream().findFirst();
		} catch (IOException e) {
			return Optional.empty();
		}
	}

	String restoreAdvice() {
		StringBuilder text = new StringBuilder("To repair it, restore the newest backup");
		newest().ifPresentOrElse(
				zip -> text.append(":\n  ").append(zip),
				() -> text.append(" from\n  ").append(backupDir));
		if (databaseFile != null)
			text.append("\nMove ").append(databaseFile.getFileName()).append(" and ")
					.append(DatabaseGeneration.markerFor(databaseFile).getFileName()).append(" out of\n  ")
					.append(databaseFile.getParent())
					.append("\n(keep them until everything works again), unzip the backup into that\n"
							+ "folder and start TourGaze again.");
		return text.append(" Step by step: README, \"Restoring a database backup\".").toString();
	}

	static String keptCopyNote(Path keptCopy) {
		return keptCopy == null ? ""
				: "\n\nThe database file as it was before this start is kept as\n  " + keptCopy
						+ "\nIt may hold data newer than the backup: do not restore it, but keep it.";
	}
}
