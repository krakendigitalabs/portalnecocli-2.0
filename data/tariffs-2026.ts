export type OfficialTariffVehicle = "motocarro" | "moto" | "taxi";

export interface OfficialTariffEntry {
  vehicle: OfficialTariffVehicle;
  zone: string;
  origin: string;
  destination: string;
  priceCop: number;
  aliases?: string[];
  isUrban?: boolean;
  isNightFixed?: boolean;
}

export const TARIFF_RULES_2026 = {
  motocarro: {
    urbanBaseCop: 6600,
    nightMultiplier: 2,
    nightStartHour: 20,
    nightEndHour: 5,
    note: "Casco urbano $6.600 COP. Carga pesada negociable con el conductor. Tarifa nocturna (8:00 PM a 5:00 AM) corresponde al doble.",
  },
  moto: {
    urbanBaseCop: 3000,
    urbanNightCop: 4000,
    nightMultiplier: 1,
    nightStartHour: 20,
    nightEndHour: 5,
    note: "Casco urbano sencilla $3.000 COP; barrios periféricos urbanos y tarifa urbana nocturna (después de 8:00 PM) $4.000 COP.",
  },
  taxi: {
    urbanBaseCop: 9000,
    nightMultiplier: 1,
    nightStartHour: 20,
    nightEndHour: 5,
    note: "Tarifas diurnas oficiales desde Centro / Hospital / Plaza de Necoclí hacia rutas urbanas, rurales e intermunicipales.",
  },
} as const;

export const MOTOCARRO_TARIFFS_2026: OfficialTariffEntry[] = [
  // Casco Urbano
  { vehicle: "motocarro", zone: "Casco Urbano", origin: "Necoclí", destination: "Casco Urbano", priceCop: 6600, isUrban: true, aliases: ["urbana", "centro", "casco urbano necocli"] },

  // Vía San Sebastián
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Mirador", priceCop: 7700 },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Barrio Las Florez", priceCop: 11000, aliases: ["las flores", "barrio las flores"] },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Entrada Simon La Pla", priceCop: 13200, aliases: ["simon la pla", "entrada simon"] },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Riki Ron", priceCop: 13200, aliases: ["ricky ron"] },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Neco Bote", priceCop: 16500 },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Urantia", priceCop: 13200 },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Esquina Caliente", priceCop: 13200 },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Campin de Jairo", priceCop: 16500, aliases: ["camping de jairo"] },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Peniel", priceCop: 16500 },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Mocho Nicolas", priceCop: 16500 },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Balastrera", priceCop: 16500 },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Nirvana", priceCop: 19800 },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "El Hoyito", priceCop: 19800, aliases: ["hoyitos", "vereda el hoyito"] },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Rio Necocli", priceCop: 29700, aliases: ["el rio"] },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Acueducto (La Mesa)", priceCop: 39600, aliases: ["acueducto", "la mesa"] },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "El Caballo", priceCop: 55000 },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Marimonda", priceCop: 66000, aliases: ["la marimonda"] },
  { vehicle: "motocarro", zone: "Vía San Sebastián", origin: "Necoclí", destination: "Lechugal", priceCop: 82500 },

  // Vía Mellito
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Aeropuerto", priceCop: 13200, aliases: ["aeropuerto necocli"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Villa Lucia", priceCop: 13200, aliases: ["villalucia"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Providencia", priceCop: 13200 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Vale Pava", priceCop: 16500, aliases: ["vale pavas"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Vale Arriba Miranda", priceCop: 19800, aliases: ["vale arriba"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Vale Adentro", priceCop: 27500 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Botijuela", priceCop: 27500, aliases: ["botifuela"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Priedrecita", priceCop: 33000, aliases: ["piedrecita", "piedrecitas"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Mellito", priceCop: 38500 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Buenos Aire, Escuel", priceCop: 49500, aliases: ["buenos aires", "buenos aires escuela"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Caribia", priceCop: 49500 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Curva de Narvaes", priceCop: 52800, aliases: ["curva de narvaez", "la curva narvaez"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Alto Rosario", priceCop: 59400, aliases: ["alto del rosario"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Sucio", priceCop: 59400 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Quebrada del Palo", priceCop: 59400 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "La Merced", priceCop: 59400 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Mulato", priceCop: 59400, aliases: ["mulatos"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Limoncito", priceCop: 60500 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Cativo", priceCop: 66000 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "La Yaya", priceCop: 71500 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Los Naranjos", priceCop: 88000, aliases: ["los naranjos mellito"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Changas", priceCop: 93500, aliases: ["las changas"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Zapata", priceCop: 93500 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "El Bolao", priceCop: 99000 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Iguana Porvenir", priceCop: 99000 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Iguana Central", priceCop: 110000 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "Pajon", priceCop: 39600 },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "El Cedro (La Bomba)", priceCop: 42900, aliases: ["el cedro", "la bomba cedro"] },
  { vehicle: "motocarro", zone: "Vía Mellito", origin: "Necoclí", destination: "La Gran Colomba", priceCop: 42900, aliases: ["la gran colombia"] },

  // Vía Garitón
  { vehicle: "motocarro", zone: "Vía Garitón", origin: "Necoclí", destination: "Guacamaya Arriba", priceCop: 33000 },
  { vehicle: "motocarro", zone: "Vía Garitón", origin: "Necoclí", destination: "Guacamaya Abajo", priceCop: 39600 },
  { vehicle: "motocarro", zone: "Vía Garitón", origin: "Necoclí", destination: "Gariton", priceCop: 44000 },
  { vehicle: "motocarro", zone: "Vía Garitón", origin: "Necoclí", destination: "Almacigo Arriba", priceCop: 66000 },
  { vehicle: "motocarro", zone: "Vía Garitón", origin: "Necoclí", destination: "Bejuco", priceCop: 66000 },
  { vehicle: "motocarro", zone: "Vía Garitón", origin: "Necoclí", destination: "Almacigo Abajo", priceCop: 71500 },
  { vehicle: "motocarro", zone: "Vía Garitón", origin: "Necoclí", destination: "Chapal Las Vegas", priceCop: 92400, aliases: ["chapales las vegas"] },

  // Vía Pueblo Nuevo
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Bobal", priceCop: 13200, aliases: ["albobal"] },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Franklin", priceCop: 22000 },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Loma de Machado", priceCop: 33000 },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Sevilla", priceCop: 39600, aliases: ["cevilla"] },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Bobal Carito", priceCop: 46200 },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Loma de Piedra", priceCop: 60500 },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Comarca", priceCop: 66000, aliases: ["la comarca"] },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Pueblo Nuevo", priceCop: 66000 },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Brisas del Rio", priceCop: 77000 },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Ecuador", priceCop: 77000 },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Villa Sonia", priceCop: 82500 },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Villa Nueva", priceCop: 82500 },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Cenizosa", priceCop: 82500, aliases: ["la cenizosa"] },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "San Isidro", priceCop: 88000 },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Mello Villavicenci", priceCop: 99000, aliases: ["mello villavicencio"] },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Tulapita", priceCop: 99000 },
  { vehicle: "motocarro", zone: "Vía Pueblo Nuevo", origin: "Necoclí", destination: "Paraiso Tulapa", priceCop: 110000 },

  // Vía Totumo
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "El Cobre", priceCop: 11000, aliases: ["cobre"] },
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "Bobal La Playa", priceCop: 13200 },
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "Carlos Carretera", priceCop: 16500 },
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "Casa Blanca", priceCop: 19800 },
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "Carlos Adentro", priceCop: 27500 },
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "Carlos Playa", priceCop: 27500 },
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "Carlos Volcan", priceCop: 27500 },
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "La Cana", priceCop: 27500, aliases: ["la caña"] },
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "Playa Machin", priceCop: 27500 },
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "Totumo", priceCop: 27500, aliases: ["el totumo"] },
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "Seivita", priceCop: 30800, aliases: ["ceivita", "la ceibita", "ceibita"] },
  { vehicle: "motocarro", zone: "Vía Totumo", origin: "Necoclí", destination: "Puente Caiman", priceCop: 38500, aliases: ["caiman nuevo", "caiman"] },

  // Vía El Moncholo
  { vehicle: "motocarro", zone: "Vía El Moncholo", origin: "Necoclí", destination: "Barrio La Y", priceCop: 13200, aliases: ["la y", "vereda la y"] },
  { vehicle: "motocarro", zone: "Vía El Moncholo", origin: "Necoclí", destination: "El Lejano", priceCop: 19800, aliases: ["lejano"] },
  { vehicle: "motocarro", zone: "Vía El Moncholo", origin: "Necoclí", destination: "Moncholo", priceCop: 26400 },
  { vehicle: "motocarro", zone: "Vía El Moncholo", origin: "Necoclí", destination: "Moncholo Cementerio", priceCop: 29700 },
  { vehicle: "motocarro", zone: "Vía El Moncholo", origin: "Necoclí", destination: "Nuevo Oriente", priceCop: 33000 },
  { vehicle: "motocarro", zone: "Vía El Moncholo", origin: "Necoclí", destination: "Arizal Teofilo", priceCop: 36300, aliases: ["arizal"] },
  { vehicle: "motocarro", zone: "Vía El Moncholo", origin: "Necoclí", destination: "Arizal Caseta", priceCop: 46200 },
  { vehicle: "motocarro", zone: "Vía El Moncholo", origin: "Necoclí", destination: "Finca La Gloria", priceCop: 55000 },

  // Vía Aguas Clara
  { vehicle: "motocarro", zone: "Vía Aguas Clara", origin: "Necoclí", destination: "Yoqui Cenizosa", priceCop: 99000 },
  { vehicle: "motocarro", zone: "Vía Aguas Clara", origin: "Necoclí", destination: "Comejen", priceCop: 99000 },
  { vehicle: "motocarro", zone: "Vía Aguas Clara", origin: "Necoclí", destination: "Los Naranjos (Aguas Clara)", priceCop: 99000, aliases: ["naranjos aguas clara"] },
  { vehicle: "motocarro", zone: "Vía Aguas Clara", origin: "Necoclí", destination: "Nueva Luz", priceCop: 108900 },
  { vehicle: "motocarro", zone: "Vía Aguas Clara", origin: "Necoclí", destination: "El Indio", priceCop: 108900 },
  { vehicle: "motocarro", zone: "Vía Aguas Clara", origin: "Necoclí", destination: "La Magdalena", priceCop: 108900 },
];

export const TAXI_TARIFFS_2026: OfficialTariffEntry[] = [
  // Rutas Urbanas y Cercanas
  { vehicle: "taxi", zone: "Rutas Urbanas y Cercanas", origin: "Necoclí", destination: "Urbana", priceCop: 9000, isUrban: true, aliases: ["casco urbano", "centro"] },
  { vehicle: "taxi", zone: "Rutas Urbanas y Cercanas", origin: "Hospital", destination: "Centro", priceCop: 9000, isUrban: true, aliases: ["hospital al centro"] },
  { vehicle: "taxi", zone: "Rutas Urbanas y Cercanas", origin: "Hospital", destination: "Aeropuerto Necoclí", priceCop: 18000, aliases: ["hospital aeropuerto necocli"] },
  { vehicle: "taxi", zone: "Rutas Urbanas y Cercanas", origin: "Plaza", destination: "Aeropuerto Necoclí", priceCop: 15000, aliases: ["aeropuerto necocli", "aeropuerto", "plaza aeropuerto"] },
  { vehicle: "taxi", zone: "Rutas Urbanas y Cercanas", origin: "Hospital", destination: "Barrios Norte", priceCop: 10000 },
  { vehicle: "taxi", zone: "Rutas Urbanas y Cercanas", origin: "Hospital", destination: "Diamante Béisbol", priceCop: 10000, aliases: ["diamante de beisbol"] },
  { vehicle: "taxi", zone: "Rutas Urbanas y Cercanas", origin: "Hospital", destination: "Calle del Cementerio", priceCop: 10000 },
  { vehicle: "taxi", zone: "Rutas Urbanas y Cercanas", origin: "Hospital", destination: "Hotel San Sebastián", priceCop: 10000 },

  // Rutas Rurales y Veredales
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "San Sebastián Vereda", priceCop: 25000, aliases: ["san sebastian"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Vereda El Hoyito", priceCop: 35000, aliases: ["el hoyito", "hoyito"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Bobal", priceCop: 18000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Cevilla", priceCop: 50000, aliases: ["sevilla"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Comarca", priceCop: 120000, aliases: ["la comarca"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Pueblo Nuevo", priceCop: 120000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Brisas del Río (Pueblo Nuevo)", priceCop: 130000, aliases: ["brisas del rio"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Mello Villavicencio", priceCop: 170000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Carlos Carretera", priceCop: 24000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Carlos Playa", priceCop: 30000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Carlos Adentro", priceCop: 30000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Casa Blanca (Vía)", priceCop: 24000, aliases: ["casa blanca"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Casa Blanca (Playa)", priceCop: 27000, aliases: ["casa blanca playa"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Bodega", priceCop: 28000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Barrio Seco", priceCop: 32000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Totumo (Vía)", priceCop: 28000, aliases: ["totumo"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Totumo (Playa)", priceCop: 32000, aliases: ["totumo playa"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Ceivita", priceCop: 32000, aliases: ["seivita", "ceibita", "la ceibita"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Caimán Nuevo (Puente)", priceCop: 36000, aliases: ["puente caiman", "caiman nuevo"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Caimán Agro", priceCop: 40000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Tie", priceCop: 60000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Macay", priceCop: 70000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Punta de Piedra", priceCop: 80000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Villalucia", priceCop: 20000, aliases: ["villa lucia"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Moncholo", priceCop: 45000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Vale Pavas", priceCop: 25000, aliases: ["vale pava"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Botijuela", priceCop: 25000, aliases: ["botifuela"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Buenos Aires", priceCop: 30000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Piedrecitas", priceCop: 50000, aliases: ["piedrecita", "priedrecita"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Guacamaya Vereda", priceCop: 35000, aliases: ["guacamaya"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Gariton", priceCop: 65000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Almacigo Arriba", priceCop: 80000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Almacigo Abajo", priceCop: 100000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Caribia", priceCop: 60000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Limoncito Inicio", priceCop: 75000, aliases: ["limoncito"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Limoncito (Río)", priceCop: 85000, aliases: ["limoncito rio"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Entrada Mellito", priceCop: 40000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Mellito", priceCop: 50000 },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Curva de Narváez", priceCop: 65000, aliases: ["curva de narvaes"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Changas", priceCop: 120000, aliases: ["las changas"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "San Juaquín", priceCop: 40000, aliases: ["san joaquin"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Mulatos", priceCop: 70000, aliases: ["mulato"] },
  { vehicle: "taxi", zone: "Rutas Rurales y Veredales", origin: "Necoclí", destination: "Zapata", priceCop: 100000 },

  // Rutas Intermunicipales
  { vehicle: "taxi", zone: "Rutas Intermunicipales", origin: "Necoclí", destination: "El Dos", priceCop: 100000 },
  { vehicle: "taxi", zone: "Rutas Intermunicipales", origin: "Necoclí", destination: "Turbo", priceCop: 125000 },
  { vehicle: "taxi", zone: "Rutas Intermunicipales", origin: "Necoclí", destination: "El Tres", priceCop: 130000 },
  { vehicle: "taxi", zone: "Rutas Intermunicipales", origin: "Necoclí", destination: "Currulao", priceCop: 160000 },
  { vehicle: "taxi", zone: "Rutas Intermunicipales", origin: "Necoclí", destination: "Apartadó", priceCop: 202000 },
  { vehicle: "taxi", zone: "Rutas Intermunicipales", origin: "Necoclí", destination: "Aeropuerto Carepa (Antonio Roldán)", priceCop: 240000, aliases: ["aeropuerto carepa", "carepa", "antonio roldan"] },
  { vehicle: "taxi", zone: "Rutas Intermunicipales", origin: "Necoclí", destination: "Damaquiel", priceCop: 130000 },
  { vehicle: "taxi", zone: "Rutas Intermunicipales", origin: "Necoclí", destination: "Uveros", priceCop: 160000 },
  { vehicle: "taxi", zone: "Rutas Intermunicipales", origin: "Necoclí", destination: "San Juan de Urabá", priceCop: 190000, aliases: ["san juan"] },
  { vehicle: "taxi", zone: "Rutas Intermunicipales", origin: "Necoclí", destination: "Arboletes", priceCop: 220000 },
];

export const MOTO_TAXI_TARIFFS_2026: OfficialTariffEntry[] = [
  // Casco Urbano
  { vehicle: "moto", zone: "Casco Urbano", origin: "Centro", destination: "Urbana Sencilla", priceCop: 3000, isUrban: true, aliases: ["urbana", "casco urbano", "centro"] },
  { vehicle: "moto", zone: "Casco Urbano", origin: "Cristóbal Colón", destination: "Cristóbal Colón al Cementerio", priceCop: 4000, isUrban: true },
  { vehicle: "moto", zone: "Casco Urbano", origin: "Cristóbal Colón", destination: "Cristóbal Colón al Hospital", priceCop: 4000, isUrban: true },
  { vehicle: "moto", zone: "Casco Urbano", origin: "María Antonia", destination: "María Antonia al Hospital", priceCop: 4000, isUrban: true },
  { vehicle: "moto", zone: "Casco Urbano", origin: "Villa López", destination: "Villa López al Cementerio", priceCop: 4000, isUrban: true },
  { vehicle: "moto", zone: "Casco Urbano", origin: "Alejandría", destination: "Alejandría al Cementerio", priceCop: 4000, isUrban: true },
  { vehicle: "moto", zone: "Casco Urbano", origin: "Centro", destination: "Urbana Nocturna (Después de 8pm)", priceCop: 4000, isUrban: true, isNightFixed: true, aliases: ["urbana nocturna"] },

  // Vía Totumo
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "El Cobre", priceCop: 4000, aliases: ["centro al cobre", "cobre"] },
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "Albobal", priceCop: 5000, aliases: ["centro albobal", "bobal"] },
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "Carlos Carretera", priceCop: 7000, aliases: ["centro al carlos carretera"] },
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "Carlos Playa", priceCop: 10000, aliases: ["centro al carlos playa"] },
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "Carlos Adentro", priceCop: 10000, aliases: ["centro al carlos adentro"] },
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "Casa Blanca", priceCop: 10000, aliases: ["centro a casa blanca"] },
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "Bodega", priceCop: 12000, aliases: ["centro a bodega"] },
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "La Caña", priceCop: 15000, aliases: ["centro a la caña", "la cana"] },
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "Totumo", priceCop: 15000, aliases: ["centro al totumo", "el totumo"] },
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "La Ceibita", priceCop: 17000, aliases: ["centro a la ceibita", "ceivita", "seivita"] },
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "Caimán (Indio)", priceCop: 22000, aliases: ["centro a caiman", "caiman indio", "caiman"] },
  { vehicle: "moto", zone: "Vía Totumo", origin: "Centro", destination: "Tie", priceCop: 26000, aliases: ["centro a tie"] },

  // Vía Caña Flechal
  { vehicle: "moto", zone: "Vía Caña Flechal", origin: "Centro", destination: "Mirador", priceCop: 4000, aliases: ["centro al mirador"] },
  { vehicle: "moto", zone: "Vía Caña Flechal", origin: "Centro", destination: "Las Flores", priceCop: 5000, aliases: ["centro a las flores", "las florez"] },
  { vehicle: "moto", zone: "Vía Caña Flechal", origin: "Centro", destination: "San Sebastián", priceCop: 6000, aliases: ["centro a san sebastian"] },
  { vehicle: "moto", zone: "Vía Caña Flechal", origin: "Centro", destination: "Peniel", priceCop: 8000, aliases: ["centro a peniel"] },
  { vehicle: "moto", zone: "Vía Caña Flechal", origin: "Centro", destination: "Hoyitos", priceCop: 10000, aliases: ["centro a hoyitos", "el hoyito"] },
  { vehicle: "moto", zone: "Vía Caña Flechal", origin: "Centro", destination: "Río", priceCop: 12000, aliases: ["centro al rio", "rio necocli"] },
  { vehicle: "moto", zone: "Vía Caña Flechal", origin: "Centro", destination: "La Mesa", priceCop: 17000, aliases: ["centro a la mesa", "acueducto"] },
  { vehicle: "moto", zone: "Vía Caña Flechal", origin: "Centro", destination: "Caballo", priceCop: 25000, aliases: ["centro al caballo", "el caballo"] },
  { vehicle: "moto", zone: "Vía Caña Flechal", origin: "Centro", destination: "La Marimonda", priceCop: 25000, aliases: ["centro a la marimonda", "marimonda"] },
  { vehicle: "moto", zone: "Vía Caña Flechal", origin: "Centro", destination: "Lechugal", priceCop: 35000, aliases: ["centro al lechugal"] },
  { vehicle: "moto", zone: "Vía Caña Flechal", origin: "Centro", destination: "Cerro del Aguila", priceCop: 60000, aliases: ["centro al cerro del aguila"] },

  // Vía Pueblo Nuevo
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "La Escoba", priceCop: 8000, aliases: ["centro a la escoba"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "Vereda La Escoba", priceCop: 17000, aliases: ["centro a vereda la escoba"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "Sevilla", priceCop: 17000, aliases: ["centro a sevilla", "cevilla"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "Bobal Carito", priceCop: 22000, aliases: ["centro a bobal carito"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "Loma de Piedra", priceCop: 30000, aliases: ["centro a loma de piedra"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "La Comarca", priceCop: 32000, aliases: ["centro a la comarca", "comarca"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "Pueblo Nuevo", priceCop: 35000, aliases: ["centro a pueblo nuevo"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "Brisas del Río", priceCop: 40000, aliases: ["centro a brisas del rio"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "Mello Villavicencio", priceCop: 45000, aliases: ["centro al mello villavicencio"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "Palmares", priceCop: 55000, aliases: ["centro a palmares"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "La Cenizosa", priceCop: 40000, aliases: ["centro a la cenizosa", "cenizosa"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "Tulapita", priceCop: 50000, aliases: ["centro a tulapita"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "Paraiso Tulapa", priceCop: 55000, aliases: ["centro a paraiso tulapa"] },
  { vehicle: "moto", zone: "Vía Pueblo Nuevo", origin: "Centro", destination: "La Coroza", priceCop: 70000, aliases: ["centro a la coroza"] },

  // Vía Moncholo
  { vehicle: "moto", zone: "Vía Moncholo", origin: "Centro", destination: "Vereda La Y", priceCop: 5000, aliases: ["centro a la vereda la y", "barrio la y", "la y"] },
  { vehicle: "moto", zone: "Vía Moncholo", origin: "Centro", destination: "Lejano", priceCop: 8000, aliases: ["centro al lejano", "el lejano"] },
  { vehicle: "moto", zone: "Vía Moncholo", origin: "Centro", destination: "Moncholo", priceCop: 12000, aliases: ["centro al moncholo"] },
  { vehicle: "moto", zone: "Vía Moncholo", origin: "Centro", destination: "Cementerio (Moncholo)", priceCop: 14000, aliases: ["centro al cementerio", "moncholo cementerio"] },
  { vehicle: "moto", zone: "Vía Moncholo", origin: "Centro", destination: "Nuevo Oriente", priceCop: 17000, aliases: ["centro a nuevo oriente"] },
  { vehicle: "moto", zone: "Vía Moncholo", origin: "Centro", destination: "Arizal", priceCop: 18000, aliases: ["centro al arizal"] },
  { vehicle: "moto", zone: "Vía Moncholo", origin: "Centro", destination: "La Chocha", priceCop: 22000, aliases: ["centro a la chocha"] },

  // Vía Mellito
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Villa Lucia", priceCop: 6000, aliases: ["centro a villa lucia", "villalucia"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Providencia", priceCop: 7000, aliases: ["centro a providencia"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Vale", priceCop: 8000, aliases: ["centro al vale"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Vale Arriba", priceCop: 10000, aliases: ["centro al vale arriba"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Vale Pavas", priceCop: 10000, aliases: ["centro al vale pavas", "vale pava"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Vale Adentro", priceCop: 12000, aliases: ["centro al vale adentro"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Botifuela", priceCop: 12000, aliases: ["centro a botifuela", "botijuela"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Piedrecita", priceCop: 15000, aliases: ["centro a piedrecita", "priedrecita", "piedrecitas"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Buenos Aires", priceCop: 18000, aliases: ["centro a buenos aires"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Sector Guacamaya", priceCop: 18000, aliases: ["centro a sector guacamaya", "guacamaya"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Japón", priceCop: 18000, aliases: ["centro a japon"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Caribia", priceCop: 20000, aliases: ["centro a caribia"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Mellito", priceCop: 20000, aliases: ["centro al mellito"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Casa Luker", priceCop: 22000, aliases: ["centro a casa luker"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "La Curva Narváez", priceCop: 25000, aliases: ["centro a la curva narvaez", "curva de narvaes"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "La Bomba Cedro", priceCop: 25000, aliases: ["centro a la bomba cedro", "el cedro"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Los Cedros", priceCop: 25000, aliases: ["centro a los cedros"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Gariton", priceCop: 25000, aliases: ["centro a gariton"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Limoncito", priceCop: 25000, aliases: ["centro al limoncito"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Almacigo Abajo", priceCop: 30000, aliases: ["centro al almacigo abajo"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Almacigo Arriba", priceCop: 30000, aliases: ["centro al almacigo arriba"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "La Gran Colombia", priceCop: 30000, aliases: ["centro a la gran colombia", "la gran colomba"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Carreto", priceCop: 30000, aliases: ["centro al carreto"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Alto del Rosario", priceCop: 30000, aliases: ["centro al alto del rosario", "alto rosario"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Sucio", priceCop: 30000, aliases: ["centro al sucio"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Mulatos", priceCop: 35000, aliases: ["centro a mulatos", "mulato"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Chapales La (Vegas)", priceCop: 35000, aliases: ["centro a chapales", "chapal las vegas"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "La Yaya", priceCop: 40000, aliases: ["centro a la yaya"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Las Changas", priceCop: 40000, aliases: ["centro a las changas", "changas"] },
  { vehicle: "moto", zone: "Vía Mellito", origin: "Centro", destination: "Zapata", priceCop: 45000, aliases: ["centro a zapata"] },
];

export const ALL_OFFICIAL_TARIFFS_2026: Record<OfficialTariffVehicle, OfficialTariffEntry[]> = {
  motocarro: MOTOCARRO_TARIFFS_2026,
  moto: MOTO_TAXI_TARIFFS_2026,
  taxi: TAXI_TARIFFS_2026,
};

function formatTariffKnowledge(vehicle: OfficialTariffVehicle): string {
  const entries = ALL_OFFICIAL_TARIFFS_2026[vehicle];
  const grouped = new Map<string, string[]>();

  for (const entry of entries) {
    const values = grouped.get(entry.zone) ?? [];
    values.push(`${entry.destination}: $${entry.priceCop.toLocaleString("es-CO")}`);
    grouped.set(entry.zone, values);
  }

  return [...grouped.entries()]
    .map(([zone, values]) => `${zone}: ${values.join(" | ")}`)
    .join("\n");
}

/** Resumen compacto generado desde las tablas oficiales para agentes y UI. */
export const TARIFF_KNOWLEDGE_SUMMARY_2026 = [
  `MOTOCARRO 2026: ${TARIFF_RULES_2026.motocarro.note}`,
  formatTariffKnowledge("motocarro"),
  `MOTO TAXI 2026: ${TARIFF_RULES_2026.moto.note}`,
  formatTariffKnowledge("moto"),
  `TAXI AMARILLO 2026: ${TARIFF_RULES_2026.taxi.note}`,
  formatTariffKnowledge("taxi"),
  "DOMICILIOS: usar Moto Taxi para compras, farmacia, supermercados, comidas y entregas a hoteles o playas.",
].join("\n");
