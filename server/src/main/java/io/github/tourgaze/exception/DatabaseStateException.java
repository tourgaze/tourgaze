/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.exception;

/**
 * The database is in a state TourGaze must not run on: it fell back to an older
 * state, or its migration history doesn't match this build. The message is
 * written for the person who started the app and says how to repair it: the
 * desktop build shows it as is, the console via the failure analyzer.
 */
public class DatabaseStateException extends RuntimeException {

	public DatabaseStateException(String message) {
		super(message);
	}
}
