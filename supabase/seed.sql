-- Datos iniciales: los mismos 8 paquetes que el modo local de demostración
insert into public.packages (id, tracking_code, destination_hub, weight_kg, priority, status, "timestamp") values
('3f8a1c52-7b3e-4d19-9a6c-0e5d2b7f1a01','LTK-0001-ES','Madrid - Coslada',4.2,'CRITICAL','IN_TRANSIT','2026-03-02T08:15:00Z'),
('9b2e4d70-1c6a-4f83-8d52-6a1f3c9e2b02','LTK-0002-ES','Barcelona - El Prat',12.75,'STANDARD','INSPECTED','2026-03-02T09:40:00Z'),
('c41d7e96-5a28-4b0f-a3e1-2d8c6f4b7a03','LTK-0003-ES','Valencia - Silla',0.8,'LOW','REJECTED','2026-03-02T10:05:00Z'),
('7d5f0a38-e2b4-4c61-b9a7-8f3e1d6c5b04','LTK-0004-ES','Sevilla - La Rinconada',23.4,'CRITICAL','INSPECTED','2026-03-03T07:30:00Z'),
('a86c3b14-9d07-4e52-8c1a-5b2f7e0d9c05','LTK-0005-ES','Bilbao - Zamudio',7.1,'STANDARD','IN_TRANSIT','2026-03-03T11:20:00Z'),
('2e9b6f81-4a3d-4c75-b0e8-1c7a5d3f8b06','LTK-0006-ES','Zaragoza - Plaza',15.0,'LOW','IN_TRANSIT','2026-03-03T13:50:00Z'),
('f07a4d25-b81c-4e93-9d60-3a9e2c5b1f07','LTK-0007-ES','Málaga - Guadalhorce',2.35,'CRITICAL','REJECTED','2026-03-04T08:00:00Z'),
('5c1e8a97-3f64-4b28-a7d5-9e0b4f6a2d08','LTK-0008-ES','A Coruña - Sabón',9.9,'STANDARD','INSPECTED','2026-03-04T12:25:00Z')
on conflict (id) do nothing;
