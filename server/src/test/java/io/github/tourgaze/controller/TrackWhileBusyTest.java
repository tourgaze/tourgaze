/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.controller;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.CountDownLatch;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.task.AsyncTaskExecutor;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import io.github.tourgaze.entity.Activity;
import io.github.tourgaze.repository.ActivityRepository;
import io.github.tourgaze.store.StorageService;
import io.github.tourgaze.util.ShortId;

/** 1.6.1: with all background threads busy (after a big import) no ride could be opened. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class TrackWhileBusyTest {

	@TempDir
	static Path tmp;

	@DynamicPropertySource
	static void dirs(DynamicPropertyRegistry reg) {
		reg.add("tourgaze.data-dir", () -> tmp.resolve("data").toString().replace('\\', '/'));
		reg.add("tourgaze.repository-dir", () -> tmp.resolve("repo").toString().replace('\\', '/'));
	}

	@LocalServerPort
	int port;
	@Autowired
	@Qualifier("applicationTaskExecutor")
	AsyncTaskExecutor backgroundJobs;
	@Autowired
	StorageService storage;
	@Autowired
	ActivityRepository activityRepo;

	@Test
	void trackOpensWhileBackgroundJobsUseEveryThread() throws Exception {
		String id = ShortId.next();
		Path file = Files.writeString(tmp.resolve("ride.gpx"), """
				<gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>
				<trkpt lat="47.20" lon="11.40"><time>2026-01-01T10:00:00Z</time></trkpt>
				<trkpt lat="47.21" lon="11.40"><time>2026-01-01T10:01:00Z</time></trkpt>
				</trkseg></trk></gpx>""");
		storage.moveIntoStore(file, id + "/ride.gpx");
		Activity a = new Activity();
		a.setId(id);
		a.setSourceFilename(id + "/ride.gpx");
		a.setSourceFormat("gpx");
		a.setSourceHash("hash-" + id);
		a.setName("Ride");
		a.setImportedAt(Instant.now());
		activityRepo.save(a);

		CountDownLatch done = new CountDownLatch(1);
		try {
			for (int i = 0; i < 100; i++)
				backgroundJobs.submit(() -> {
					done.await();
					return null;
				});
			try (HttpClient http = HttpClient.newHttpClient()) {
				var response = http.send(HttpRequest
						.newBuilder(URI.create("http://localhost:" + port + "/api/activities/" + id + "/track"))
						.timeout(Duration.ofSeconds(10)).build(), BodyHandlers.ofString());
				assertThat(response.statusCode()).isEqualTo(200);
				assertThat(response.body()).contains("47.21");
			}
		} finally {
			done.countDown();
		}
	}
}
