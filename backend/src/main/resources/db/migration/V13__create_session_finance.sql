CREATE TABLE session_finances (
    session_id UUID PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
    male_count INTEGER NOT NULL DEFAULT 0 CHECK (male_count >= 0),
    male_fee_per_person BIGINT NOT NULL DEFAULT 0 CHECK (male_fee_per_person >= 0),
    female_count INTEGER NOT NULL DEFAULT 0 CHECK (female_count >= 0),
    female_fee_per_person BIGINT NOT NULL DEFAULT 0 CHECK (female_fee_per_person >= 0),
    court_count INTEGER NOT NULL DEFAULT 0 CHECK (court_count >= 0),
    court_hours NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (court_hours >= 0),
    court_hourly_rate BIGINT NOT NULL DEFAULT 0 CHECK (court_hourly_rate >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE session_finance_shuttle_items (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES session_finances(session_id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL CHECK (length(btrim(name)) > 0),
    quantity INTEGER NOT NULL CHECK (quantity >= 0),
    unit_price BIGINT NOT NULL CHECK (unit_price >= 0),
    sort_order INTEGER NOT NULL CHECK (sort_order >= 0)
);

CREATE INDEX idx_session_finance_shuttle_items_session_sort
    ON session_finance_shuttle_items (session_id, sort_order, id);
