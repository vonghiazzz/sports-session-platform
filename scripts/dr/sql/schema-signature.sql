\pset tuples_only on
\pset format unaligned

WITH signature_lines AS (
    SELECT concat_ws(
        E'\t',
        'COLUMN',
        c.table_name,
        c.ordinal_position::text,
        c.column_name,
        c.data_type,
        c.udt_name,
        c.is_nullable,
        COALESCE(c.column_default, '')
    ) AS line
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'

    UNION ALL

    SELECT concat_ws(
        E'\t',
        'CONSTRAINT',
        cls.relname,
        con.conname,
        con.contype::text,
        pg_get_constraintdef(con.oid, true)
    )
    FROM pg_constraint con
    JOIN pg_class cls ON cls.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = cls.relnamespace
    WHERE ns.nspname = 'public'

    UNION ALL

    SELECT concat_ws(E'\t', 'INDEX', i.tablename, i.indexname, i.indexdef)
    FROM pg_indexes i
    WHERE i.schemaname = 'public'

    UNION ALL

    SELECT concat_ws(
        E'\t',
        'SEQUENCE',
        s.sequence_name,
        s.data_type,
        COALESCE(s.start_value, ''),
        COALESCE(s.minimum_value, ''),
        COALESCE(s.maximum_value, ''),
        COALESCE(s.increment, '')
    )
    FROM information_schema.sequences s
    WHERE s.sequence_schema = 'public'

    UNION ALL

    SELECT concat_ws(
        E'\t',
        'FUNCTION',
        p.oid::regprocedure::text,
        pg_get_functiondef(p.oid)
    )
    FROM pg_proc p
    JOIN pg_namespace ns ON ns.oid = p.pronamespace
    WHERE ns.nspname = 'public'

    UNION ALL

    SELECT concat_ws(
        E'\t',
        'TRIGGER',
        t.event_object_table,
        t.trigger_name,
        t.event_manipulation,
        t.action_timing,
        t.action_statement
    )
    FROM information_schema.triggers t
    WHERE t.trigger_schema = 'public'
)
SELECT line
FROM signature_lines
ORDER BY line;
