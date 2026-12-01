package com.sportssession.platform.player.domain;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PlayerPhoneNumberTest {

    @Test
    void normalizesVietnameseLocalNumberToE164() {
        assertThat(PlayerPhoneNumber.normalize("0912 345 678"))
                .isEqualTo("+84912345678");
    }

    @Test
    void acceptsVietnamCountryCodeAndInternationalFormat() {
        assertThat(PlayerPhoneNumber.normalize("84912345678"))
                .isEqualTo("+84912345678");
        assertThat(PlayerPhoneNumber.normalize("+84912345678"))
                .isEqualTo("+84912345678");
    }

    @Test
    void exposesOnlyLastFourDigits() {
        assertThat(PlayerPhoneNumber.last4("+84912345678"))
                .isEqualTo("5678");
        assertThat(PlayerPhoneNumber.last4(null)).isNull();
    }

    @Test
    void rejectsAmbiguousOrMalformedNumbers() {
        assertThatThrownBy(() -> PlayerPhoneNumber.normalize("12345"))
                .isInstanceOf(InvalidPlayerPhoneNumberException.class);
    }
}
