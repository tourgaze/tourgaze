/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

import io.github.tourgaze.config.RetryConfig;

/**
 * A map-tile API that drops a connection must not cost the tile. Checks the
 * wiring too: without {@link RetryConfig}'s enabling annotation,
 * {@code @Retryable} on {@link TileFetcher} is silently ignored.
 */
class TileFetcherRetryTest {

	@Test
	void twoDroppedConnectionsAreRetried() throws Exception {
		try (FlakyServer server = new FlakyServer(2); var ctx = context()) {
			var response = ctx.getBean(TileFetcher.class).fetch(server.url());

			assertThat(response.statusCode()).isEqualTo(200);
			assertThat(server.requests()).isEqualTo(3);
		}
	}

	@Test
	void theThirdFailureReachesTheCallerAsIOException() throws Exception {
		try (FlakyServer server = new FlakyServer(Integer.MAX_VALUE); var ctx = context()) {
			TileFetcher fetcher = ctx.getBean(TileFetcher.class);

			assertThatThrownBy(() -> fetcher.fetch(server.url())).isInstanceOf(IOException.class);
			assertThat(server.requests()).isEqualTo(3);
		}
	}

	private static AnnotationConfigApplicationContext context() {
		return new AnnotationConfigApplicationContext(RetryConfig.class, TileFetcher.class);
	}

	/**
	 * Breaks off the first {@code failures} answers halfway and completes the rest.
	 * Halfway, not
	 * before the first byte: an unanswered GET is repeated by the JDK's HttpClient
	 * itself, which
	 * would hide whether {@code @Retryable} works.
	 */
	private static final class FlakyServer implements AutoCloseable {

		private final ServerSocket socket = new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
		private final AtomicInteger requests = new AtomicInteger();

		FlakyServer(int failures) throws IOException {
			Thread.ofVirtual().start(() -> {
				while (!socket.isClosed()) {
					try (Socket s = socket.accept()) {
						// An HttpClient may open a connection it never uses: only count real requests
						if (!readRequest(s))
							continue;
						String body = requests.incrementAndGet() <= failures ? "o" : "ok";
						s.getOutputStream().write(
								("HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\n" + body)
										.getBytes(StandardCharsets.US_ASCII));
						s.getOutputStream().flush();
					} catch (IOException e) {
						// closed, or the client went away
					}
				}
			});
		}

		private static boolean readRequest(Socket s) throws IOException {
			StringBuilder head = new StringBuilder();
			for (int b; (b = s.getInputStream().read()) >= 0;) {
				head.append((char) b);
				if (head.toString().endsWith("\r\n\r\n"))
					return true;
			}
			return false;
		}

		String url() {
			return "http://127.0.0.1:" + socket.getLocalPort() + "/1/2/3.png";
		}

		int requests() {
			return requests.get();
		}

		@Override
		public void close() throws IOException {
			socket.close();
		}
	}
}
