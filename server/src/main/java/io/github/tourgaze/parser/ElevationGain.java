/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.parser;

/**
 * Adds up climb and descent for formats that only carry the altitude per point.
 *
 * <p>
 * Measured from a moving anchor that only advances once the elevation has moved
 * {@link #BAND_M} away from it — so GPS/baro jitter is ignored WITHOUT discarding
 * gradual real climbs. This must be a CUMULATIVE band, not a comparison of
 * neighbouring points: dense tracks climb less than a metre per step, so a
 * per-step {@code climb > band} test silently drops the entire steady ascent and
 * reports ~0 m on long rides.
 */
class ElevationGain {

	private static final double BAND_M = 3.0;

	private Double anchor;
	private double ascentM;
	private double descentM;

	void add(Double elevationM) {
		if (elevationM == null)
			return;
		double delta = anchor == null ? 0 : elevationM - anchor;
		if (anchor != null && Math.abs(delta) <= BAND_M)
			return;
		if (delta > 0)
			ascentM += delta;
		else
			descentM -= delta;
		anchor = elevationM;
	}

	/** Metres climbed; null if none. */
	Double ascentM() {
		return ascentM > 0 ? ascentM : null;
	}

	/** Metres lost; null if none. */
	Double descentM() {
		return descentM > 0 ? descentM : null;
	}
}
