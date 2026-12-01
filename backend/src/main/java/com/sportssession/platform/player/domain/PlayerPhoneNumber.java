package com.sportssession.platform.player.domain;

public final class PlayerPhoneNumber {

    private PlayerPhoneNumber() {
    }

    public static String normalize(String raw) {
        if (raw == null) {
            throw new InvalidPlayerPhoneNumberException("phoneNumber is required");
        }

        String compact = raw.strip()
                .replace(" ", "")
                .replace("-", "")
                .replace(".", "")
                .replace("(", "")
                .replace(")", "");

        if (compact.isEmpty()) {
            throw new InvalidPlayerPhoneNumberException("phoneNumber must not be blank");
        }

        String normalized;
        if (compact.startsWith("+")) {
            normalized = compact;
        } else if (compact.startsWith("0") && compact.length() == 10) {
            normalized = "+84" + compact.substring(1);
        } else if (compact.startsWith("84") && compact.length() == 11) {
            normalized = "+" + compact;
        } else {
            throw new InvalidPlayerPhoneNumberException(
                    "phoneNumber must be a Vietnamese number or E.164 number"
            );
        }

        if (!normalized.matches("^\\+[1-9][0-9]{7,14}$")) {
            throw new InvalidPlayerPhoneNumberException("phoneNumber is invalid");
        }
        return normalized;
    }

    public static String last4(String normalized) {
        if (normalized == null) {
            return null;
        }
        String digits = normalized.replace("+", "");
        return digits.substring(Math.max(0, digits.length() - 4));
    }
}
