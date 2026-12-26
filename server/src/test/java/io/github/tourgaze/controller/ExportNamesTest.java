/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;

/** File names in the library export ZIP: sidecars are named after the part before the extension. */
class ExportNamesTest {

	@Test
	void sameRideAsFitAndGpxGetsTwoSidecarNames() {
		assertEquals(List.of("ride.fit", "ride_2.gpx", "ride_3.fit"), names("ride.fit", "ride.gpx", "ride.fit"));
	}

	@Test
	void caseAloneIsNotADifference() {
		assertEquals(List.of("Ride.FIT", "ride_2.fit"), names("Ride.FIT", "ride.fit"));
	}

	@Test
	void aNumberedNameThatExistsIsSkipped() {
		assertEquals(List.of("a_2.fit", "a.fit", "a_3.gpx"), names("a_2.fit", "a.fit", "a.gpx"));
	}

	private static List<String> names(String... originals) {
		Set<String> used = new HashSet<>();
		return List.of(originals).stream().map(n -> AdminController.uniqueName(n, used)).toList();
	}
}
