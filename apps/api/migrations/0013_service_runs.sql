-- ADR-037: does a service run again and again (recurring) or once (one_time)? Expand-only (ADR-016): a new nullable
-- column; NULL means the default for its type (offerings recurring except workshops; workshops and listings one-time).
ALTER TABLE services ADD COLUMN runs TEXT;
