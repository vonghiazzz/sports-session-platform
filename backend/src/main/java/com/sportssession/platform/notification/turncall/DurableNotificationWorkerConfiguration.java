package com.sportssession.platform.notification.turncall;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import javax.sql.DataSource;
import java.time.Clock;

@Configuration(proxyBeanMethods = false)
@Profile("notify04-durable-test")
@ConditionalOnProperty(name = {"app.turn-call.durable-schema", "app.web-push.enabled"}, havingValue = "true")
public class DurableNotificationWorkerConfiguration {
    @Bean
    DurableNotificationWorker durableNotificationWorker(Environment environment, DataSource runtime, Clock clock) {
        return DurableNotificationWorker.connect(
                environment.getProperty("app.turn-call.worker.url"),
                environment.getProperty("app.turn-call.worker.username"),
                environment.getProperty("app.turn-call.worker.password"), runtime, clock);
    }
}
