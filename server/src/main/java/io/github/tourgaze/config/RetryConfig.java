/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.resilience.annotation.EnableResilientMethods;

/**
 * Enables Spring's own {@code @Retryable} (Framework 7, no spring-retry) so
 * transient upstream failures (e.g. a public map-tile API timing out) can be
 * retried declaratively. See {@code TileFetcher}.
 */
@Configuration
@EnableResilientMethods
public class RetryConfig {
}
