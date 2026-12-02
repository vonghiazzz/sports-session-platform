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
        COALESCE(src.columns, ''),
        COALESCE(ref_cls.relname, ''),
        COALESCE(ref.columns, ''),
        con.confupdtype::text,
        con.confdeltype::text,
        con.condeferrable::text,
        con.condeferred::text,
        con.convalidated::text
    )
    FROM pg_constraint con
    JOIN pg_class cls ON cls.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = cls.relnamespace
    LEFT JOIN pg_class ref_cls ON ref_cls.oid = con.confrelid
    LEFT JOIN LATERAL (
        SELECT string_agg(att.attname, ',' ORDER BY key_column.ordinality) AS columns
        FROM unnest(con.conkey) WITH ORDINALITY AS key_column(attnum, ordinality)
        JOIN pg_attribute att
          ON att.attrelid = con.conrelid
         AND att.attnum = key_column.attnum
    ) src ON true
    LEFT JOIN LATERAL (
        SELECT string_agg(att.attname, ',' ORDER BY key_column.ordinality) AS columns
        FROM unnest(con.confkey) WITH ORDINALITY AS key_column(attnum, ordinality)
        JOIN pg_attribute att
          ON att.attrelid = con.confrelid
         AND att.attnum = key_column.attnum
    ) ref ON true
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
