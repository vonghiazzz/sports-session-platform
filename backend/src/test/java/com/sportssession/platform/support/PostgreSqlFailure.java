package com.sportssession.platform.support;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.postgresql.util.PSQLException;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

/** Assert the server error, not just Spring's exception category. */
public final class PostgreSqlFailure {
    private PostgreSqlFailure() {}

    public static void expect(ThrowingCallable action, String sqlState, String evidence) {
        Throwable failure = catchThrowable(action);
        assertThat(failure).as("expected PostgreSQL failure %s / %s", sqlState, evidence).isNotNull();
        verify(failure, sqlState, evidence);
    }

    public static void verify(Throwable failure, String sqlState, String evidence) {
        Throwable cause = failure;
        while (cause != null && !(cause instanceof PSQLException)) cause = cause.getCause();
        assertThat(cause).as("PostgreSQL root error").isInstanceOf(PSQLException.class);
        PSQLException postgres = (PSQLException) cause;
        assertThat(postgres.getSQLState()).as("SQLSTATE").isEqualTo(sqlState);
        var server = postgres.getServerErrorMessage();
        assertThat(server).isNotNull();
        assertThat(server.getMessage() + " " + server.getConstraint())
                .as("server message/constraint").contains(evidence);
    }
}
