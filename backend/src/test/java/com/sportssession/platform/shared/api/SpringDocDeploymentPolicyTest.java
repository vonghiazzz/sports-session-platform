package com.sportssession.platform.shared.api;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;

class SpringDocDeploymentPolicyTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer());

    @Test
    void apiDocumentationIsDisabledByDefault() {
        contextRunner.run(context -> {
            assertThat(context.getEnvironment().getProperty(
                    "springdoc.api-docs.enabled",
                    Boolean.class
            )).isFalse();
            assertThat(context.getEnvironment().getProperty(
                    "springdoc.swagger-ui.enabled",
                    Boolean.class
            )).isFalse();
        });
    }

    @Test
    void apiDocumentationCanBeExplicitlyEnabled() {
        contextRunner
                .withPropertyValues(
                        "APP_SPRINGDOC_API_DOCS_ENABLED=true",
                        "APP_SPRINGDOC_SWAGGER_UI_ENABLED=true"
                )
                .run(context -> {
                    assertThat(context.getEnvironment().getProperty(
                            "springdoc.api-docs.enabled",
                            Boolean.class
                    )).isTrue();
                    assertThat(context.getEnvironment().getProperty(
                            "springdoc.swagger-ui.enabled",
                            Boolean.class
                    )).isTrue();
                });
    }
}
