/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.zip.GZIPInputStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import io.github.tourgaze.dto.TrackPointDto;
import io.github.tourgaze.parser.GpxParser;
import io.github.tourgaze.parser.TrackParser;
import io.github.tourgaze.store.StorageService;

/** Track points carry the recorded time: devices don't record every second. */
class TrackCacheServiceTimeTest {

	private static final ObjectMapper JSON = new ObjectMapper();

	@TempDir
	Path cache;
	private final StorageService storage = mock(StorageService.class);
	private TrackCacheService service;

	@BeforeEach
	void setUp() {
		when(storage.cacheFile(anyString())).thenCallRealMethod();
		when(storage.chartCacheFile(anyString())).thenCallRealMethod();
		when(storage.oldCacheFiles(anyString())).thenCallRealMethod();
		when(storage.cacheDir()).thenReturn(cache);
		service = new TrackCacheService(storage, new TrackParser(List.of(new GpxParser())), JSON);
	}

	@Test
	void pointsCarrySecondsSinceTheStart() throws IOException {
		ride("2020-01-01T10:00:00Z", "2020-01-01T10:00:04Z", "2020-01-01T10:00:09.5Z", "2020-01-01T10:20:00Z");

		assertThat(read(service.getOrBuild("a", "a.gpx"))).extracting(TrackPointDto::t)
				.containsExactly(0.0, 4.0, 9.5, 1200.0);
		assertThat(read(service.getOrBuildChart("a", "a.gpx"))).extracting(TrackPointDto::t)
				.containsExactly(0.0, 4.0, 9.5, 1200.0);
	}

	@Test
	void noTimesInTheFile() throws IOException {
		ride(null, null, null);

		Path file = service.getOrBuild("a", "a.gpx");
		assertThat(read(file)).hasSize(3).extracting(TrackPointDto::t).containsOnlyNulls();
	}

	@Test
	void replacesTheCacheOfOlderVersions() throws IOException {
		Path full = Files.writeString(cache.resolve("a.json.gz"), "old");
		Path chart = Files.writeString(cache.resolve("a-chart.json.gz"), "old");
		Path other = Files.writeString(cache.resolve("b.json.gz"), "old");
		ride("2020-01-01T10:00:00Z", "2020-01-01T10:00:04Z");

		assertThat(read(service.getOrBuild("a", "a.gpx"))).extracting(TrackPointDto::t).containsExactly(0.0, 4.0);
		assertThat(full).doesNotExist();
		assertThat(chart).doesNotExist();
		assertThat(other).exists();

		service.evict("a");
		service.evict("b");
		assertThat(cache).isEmptyDirectory();
	}

	private void ride(String... times) throws IOException {
		StringBuilder gpx = new StringBuilder(
				"<gpx version=\"1.1\" creator=\"test\" xmlns=\"http://www.topografix.com/GPX/1/1\"><trk><trkseg>");
		for (int i = 0; i < times.length; i++) {
			gpx.append("<trkpt lat=\"47.%04d\" lon=\"11.0\">".formatted(i));
			if (times[i] != null)
				gpx.append("<time>").append(times[i]).append("</time>");
			gpx.append("</trkpt>");
		}
		when(storage.readStoreBytes(anyString()))
				.thenReturn(gpx.append("</trkseg></trk></gpx>").toString().getBytes(StandardCharsets.UTF_8));
	}

	private static List<TrackPointDto> read(Path file) throws IOException {
		try (var in = new GZIPInputStream(Files.newInputStream(file))) {
			return JSON.readValue(in, new TypeReference<>() {
			});
		}
	}
}
