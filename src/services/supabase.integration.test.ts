/**
 * Integración con la base de datos REAL de Supabase (solo lectura: no modifica nada).
 * Se ejecuta cuando VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY están definidas
 * (.env.local en local y variables del workflow en CI); sin ellas se omite.
 */
import { describe, expect, it } from 'vitest';

import { buildHubs, centerHub } from './hubs';
import { createSupabaseRepository, rowToPackage } from './packageRepository';
import { createSupabaseFromEnv } from './supabaseClient';

const client = createSupabaseFromEnv();

describe.skipIf(client === null)('Supabase real (solo lectura)', () => {
  it('carga el catálogo de hubs con un único hub central', async () => {
    if (!client) return;
    const records = await createSupabaseRepository(client).listHubs();
    expect(records.length).toBeGreaterThan(0);
    const hubs = buildHubs(records);
    expect(hubs.filter((h) => h.isCenter)).toHaveLength(1);
    expect(centerHub(hubs)?.distanceKm).toBe(0);
  });

  it('todas las filas de packages son válidas y apuntan a un hub existente', async () => {
    if (!client) return;
    const { data, error } = await client.from('packages').select('*');
    expect(error).toBeNull();
    const rows: readonly unknown[] = data ?? [];
    const parsed = rows.map(rowToPackage);
    expect(parsed.every((p) => p !== null)).toBe(true);

    const hubNames = new Set((await createSupabaseRepository(client).listHubs()).map((h) => h.name));
    for (const pkg of parsed) {
      if (pkg) expect(hubNames.has(pkg.destinationHub)).toBe(true);
    }
  });

  it('el historial y las notas guardados son válidos y apuntan a paquetes existentes', async () => {
    if (!client) return;
    const repo = createSupabaseRepository(client);
    const [packages, activity, notes] = await Promise.all([repo.list(), repo.listActivity(), repo.listNotes()]);
    const ids = new Set(packages.map((p) => p.id));
    expect(activity.every((a) => ids.has(a.packageId) && a.from !== a.to)).toBe(true);
    expect(notes.every((n) => ids.has(n.packageId) && n.text.trim().length > 0)).toBe(true);
  });

  it('el estado no se puede cambiar directamente: solo a través del historial', async () => {
    if (!client) return;
    // Filtro imposible: aunque el permiso existiera, no tocaría ninguna fila real
    const { error } = await client
      .from('packages')
      .update({ status: 'INSPECTED' })
      .eq('id', '00000000-0000-4000-8000-000000000000');
    expect(error?.code).toBe('42501');
  });

  it('las políticas RLS impiden borrar paquetes con la clave pública', async () => {
    if (!client) return;
    // Filtro imposible: aunque RLS fallara, no borraría ninguna fila real
    const { error } = await client.from('packages').delete().eq('id', '00000000-0000-4000-8000-000000000000');
    expect(error?.code).toBe('42501');
  });
});
