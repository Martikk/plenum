-- 6,000 closed work orders 5 months – 4 years old (with paid invoices) in the demo company, for the archive and report checks.
-- "Reset demo data" removes them again.
SET app.bypass = 'on';
SET app.tenant = '1';
INSERT INTO entities (kind, id, data, updated_at)
SELECT 'wo', 100000 + g,
  (SELECT data FROM entities WHERE kind='wo' AND id=42978) || jsonb_build_object(
    'id', 100000 + g, 'name', 'Archive-' || g || '-WO', 'closed', true,
    'createdAt', to_char(now() - ((g % 1500) + 150) * interval '1 day', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'customerRequest', CASE WHEN g = 4242 THEN 'Glycol leak at heat exchanger HX-7, needle valve weeping' ELSE 'Archived service call ' || g END,
    'buildingId', 101 + (g % 8), 'orgId', (SELECT (data->>'orgId')::int FROM entities WHERE kind='building' AND id = 101 + (g % 8)),
    'equipmentIds', CASE WHEN g % 10 = 0 THEN '[506]'::jsonb ELSE '[]'::jsonb END,
    -- time logged on the day the job was done (not today's entries of the template work order)
    'time', jsonb_build_array(jsonb_build_object('id', 1, 'personId', 3 + (g % 5), 'hours', 2 + (g % 3), 'type', 'Regular',
      'date', to_char(now() - ((g % 1500) + 150) * interval '1 day', 'YYYY-MM-DD')))),
  now() - ((g % 1500) + 150) * interval '1 day'
FROM generate_series(1, 6000) g;
INSERT INTO entities (kind, id, data)
SELECT 'invoice', 200000 + g, jsonb_build_object('id', 200000 + g, 'woId', 100000 + g, 'date', to_char(now() - ((g % 1500) + 150) * interval '1 day', 'YYYY-MM-DD'),
  'status', 'Paid', 'progress', false, 'lines', '[{"kind":"Labour","description":"Service call","amount":420}]'::jsonb)
FROM generate_series(1, 6000) g;
