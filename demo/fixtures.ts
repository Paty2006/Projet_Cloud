import type { Activity, Reservation } from "../src/types/activity.ts";
import type { AppState, Room, Salary } from "../src/state/store.ts";
import { DEFAULT_CONFIG } from "../src/state/config-defaults.ts";

export type DemoScenario = "normal" | "dense" | "empty";
const venues = ["Salle Horizon", "Auditorium des Rives", "Studio du Parc", "Gymnase des Érables"];
const names = [
  "Forum des associations",
  "Concert de la rentrée",
  "Atelier de théâtre",
  "Tournoi communautaire",
  "Rencontre des bénévoles",
  "Conférence environnement",
  "Soirée culturelle",
  "Formation des équipes",
  "Salon des artisans",
  "Répétition générale",
  "Atelier numérique",
  "Journée portes ouvertes"
];
const departments = ["Vie communautaire", "Culture", "Sports", "Formation"];
const categories = ["Organisme local", "Entreprise", "Interne"];
const jobs: Salary[] = [
  {
    id: "demo-tech",
    job: "Technicien de scène",
    rate_versions: [{ id: "tech-2025", effective_date: "2025-07-01", rate: 42, overtime_rate: 63 }]
  },
  {
    id: "demo-accueil",
    job: "Préposé à l’accueil",
    rate_versions: [{ id: "accueil-2025", effective_date: "2025-07-01", rate: 26, overtime_rate: 39 }]
  },
  { id: "demo-regie", job: "Régisseur", rate_versions: [{ id: "regie-2025", effective_date: "2025-07-01", rate: 48, overtime_rate: 72 }] }
];
const rooms: Room[] = venues.map((name, index) => ({
  id: `demo-room-${index}`,
  name,
  abbreviation: ["HOR", "RIV", "PAR", "ERA"][index],
  color: ["#246b78", "#599589", "#b38b59", "#7188a5"][index],
  pricing_grids: [
    {
      id: `grid-${index}`,
      effective_date: "2025-07-01",
      parameters: [{ id: "day", name: "Journée" }],
      client_types: categories.map((name, i) => ({ id: `client-${i}`, name })),
      cells: categories.map((_, i) => ({ parameter_id: "day", client_type_id: `client-${i}`, amount: [450, 750, 300][i] + index * 100 }))
    }
  ],
  linked_rooms: [],
  linked_staff: [],
  linked_fees: [],
  linked_tasks: []
}));

function buildYear(startYear: number, perMonth: number, factor: number): Activity[] {
  return Array.from({ length: 12 * perMonth }, (_, i) => {
    const monthIndex = Math.floor(i / perMonth);
    const month = ((monthIndex + 6) % 12) + 1;
    const year = month >= 7 ? startYear : startYear + 1;
    const date = `${year}-${String(month).padStart(2, "0")}-${String(3 + (i % perMonth) * Math.max(1, Math.floor(24 / perMonth))).padStart(2, "0")}`;
    const venue = i % venues.length;
    const category = i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
    const free = category === 2;
    const hours = 3 + (i % 5);
    const evening = i % 3 === 1;
    const staff: (NonNullable<Reservation["staff"]>[number] & { count: number; overtime_hours: number })[] = [
      { id: `staff-${i}`, salary_id: jobs[i % 3].id, hours, count: i % 4 === 0 ? 2 : 1, overtime_hours: i % 6 === 0 ? 1.5 : 0 },
      { id: `host-${i}`, salary_id: jobs[1].id, hours: 2, count: 1, overtime_hours: 0 }
    ];
    const rental = free ? 0 : Math.round((450 + venue * 175 + (i % 5) * 95) * factor);
    const technical = free ? 0 : Math.round((hours * 42 + (i % 6 === 0 ? 94.5 : 0)) * factor);
    const billed = monthIndex < 5 || i % 3 === 0;
    const state = free ? "terminee" : billed ? (i % 2 ? "facturee" : "terminee") : (["soumise", "approuvee", "planifiee"] as const)[i % 3];
    return {
      id: `DEMO-${startYear}-${String(i + 1).padStart(3, "0")}`,
      name: `${names[i % names.length]} ${Math.floor(i / names.length) + 1}`,
      responsable: ["Collectif des Rives", "Association Horizon", "Maison des jeunes", "Équipe citoyenne"][i % 4],
      date_start: date,
      date_end: date,
      client_type: free ? "interne" : "externe",
      department: departments[i % 4],
      attendees_count: 25 + (i % 8) * 35,
      event_type: ["conference", "spectacle", "parascolaire", "autre"][i % 4],
      description: "Activité fictive destinée à la vérification de l’interface.",
      state,
      reservations: [
        {
          id: `reservation-${i}`,
          room_name: venues[venue],
          tariff_id: `day::client-${category}`,
          tariff_amount: 300 + venue * 100,
          slots: [
            { date, start_time: evening ? "18:00" : "09:00", end_time: evening ? `${18 + Math.min(hours, 5)}:00` : `${9 + hours}:00` }
          ],
          staff
        }
      ],
      distributions: free
        ? []
        : [
            { id: `rental-${i}`, account_code: "4100", amount: rental, reference: billed ? `F-DEMO-${startYear}-${i + 1}` : "" },
            { id: `tech-${i}`, account_code: "4200", amount: technical, reference: billed ? `F-DEMO-${startYear}-${i + 1}` : "" }
          ],
      notes: "Données fictives. Aucun client ni paiement réel."
    };
  });
}

export function createDemoState(scenario: DemoScenario = "normal"): AppState {
  const activities = scenario === "empty" ? [] : [...buildYear(2025, 6, 0.82), ...buildYear(2026, scenario === "dense" ? 20 : 8, 1)];
  return {
    schema_version: 1,
    settings: {
      ...structuredClone(DEFAULT_CONFIG),
      theme: "dark",
      rooms: structuredClone(rooms),
      departments: [...departments],
      salaries: structuredClone(jobs),
      accounts: [
        { code: "4100", description: "Location de salles" },
        { code: "4200", description: "Services techniques" }
      ],
      last_backup_date: "2026-12-06T12:00:00.000Z",
      backup_reminder_days: 36500
    },
    activities,
    favorites: activities
      .filter(a => a.date_start.startsWith("2026-11"))
      .slice(0, 3)
      .map(a => a.id),
    selected_year: "2026-2027",
    selected_quarters: [1, 2, 3, 4]
  };
}
