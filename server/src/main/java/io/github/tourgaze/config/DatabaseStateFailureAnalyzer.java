/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.config;

import org.springframework.boot.diagnostics.AbstractFailureAnalyzer;
import org.springframework.boot.diagnostics.FailureAnalysis;

import io.github.tourgaze.exception.DatabaseStateException;

/**
 * Shows a {@link DatabaseStateException} as the clean "APPLICATION FAILED TO
 * START" report instead of a stacktrace. Its message already says what to do.
 */
public class DatabaseStateFailureAnalyzer extends AbstractFailureAnalyzer<DatabaseStateException> {

	@Override
	protected FailureAnalysis analyze(Throwable rootFailure, DatabaseStateException cause) {
		return new FailureAnalysis(cause.getMessage(), null, cause);
	}
}
