package com.sportssession.platform.notification.push;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.net.http.HttpClient;
import java.time.Duration;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "app.web-push.enabled", havingValue = "true")
public class WebPushConfiguration {
    @Bean
    ThreadPoolTaskExecutor playerTurnPushExecutor() {
        var executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(2);
        executor.setQueueCapacity(32);
        executor.setThreadNamePrefix("player-turn-push-");
        return executor;
    }

    @Bean
    WebPushGateway webPushGateway(
            @Value("${app.web-push.public-key}") String publicKey,
            @Value("${app.web-push.private-key}") String privateKey,
            @Value("${app.web-push.subject}") String subject,
            ObjectMapper json
    ) {
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
        return new JavaWebPushGateway(publicKey, privateKey, subject, json, client);
    }
}
