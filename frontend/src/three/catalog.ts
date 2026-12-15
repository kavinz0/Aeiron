// Conceptual component descriptions for the procedural models. They explain general,
// textbook-level engineering principles; numbers live only in the sourced database.
export type ModelId = "turbofan" | "liquid" | "solid" | "hall" | "ion";

export interface Component {
  id: string;
  name: string;
  role: string;
  principle: string;
  watch?: string; // what to look for in the data
}
export interface ModelDef {
  id: ModelId;
  name: string;
  family: string;
  category: string[]; // database categories this model represents
  summary: string;
  flowNote: string;
  components: Component[]; // in flow order: markers are numbered along the flow path
  related: string[]; // system slugs in the database
  camera: { position: [number, number, number]; target: [number, number, number] };
}

export const MODELS: ModelDef[] = [
  {
    id: "turbofan", name: "High-bypass turbofan", family: "air_breathing", category: ["turbofan", "turbojet"],
    summary: "Most of the air drawn in by the fan bypasses the core. Accelerating a large mass of air by a small amount is more propulsively efficient at subsonic speeds than accelerating a small mass by a lot.",
    flowNote: "Numbered along the core airflow, intake to exhaust",
    components: [
      { id: "fan", name: "Fan", role: "Compresses all incoming air slightly. Most of it leaves through the bypass duct and produces the majority of take-off thrust in a high-bypass engine.",
        principle: "Thrust comes from the momentum change of the air stream. A large fan moving a lot of air slowly gives high propulsive efficiency.",
        watch: "Bypass ratio and fan diameter in the database show how far an engine leans on this effect." },
      { id: "nacelle", name: "Nacelle and bypass duct", role: "Shapes the intake flow, carries bypass air around the core and houses the thrust reverser on many installations.",
        principle: "Intake diffusion slows the air to a speed the fan can handle; the bypass nozzle accelerates it back out.",
        watch: "Installed thrust (with nacelle and inlet losses) differs from uninstalled test-stand thrust. The J58 record stores both." },
      { id: "compressor", name: "Compressor", role: "Raises the pressure of the core air in many stages of rotating blades and stationary vanes before combustion.",
        principle: "Higher overall pressure ratio raises the thermal efficiency of the Brayton cycle, at the cost of hotter, heavier compressors.",
        watch: "Compare overall pressure ratio across engines and eras." },
      { id: "combustor", name: "Combustor", role: "Burns fuel continuously in the compressed air at nearly constant pressure.",
        principle: "Heat addition raises gas temperature; liners are cooled by film air because the flame is hotter than the metal can tolerate." },
      { id: "turbine", name: "Turbine", role: "Extracts work from the hot gas to drive the compressor and fan through concentric shafts.",
        principle: "Turbine entry temperature limits cycle performance; blades use internal cooling and thermal-barrier coatings." },
      { id: "nozzle", name: "Exhaust nozzle", role: "Accelerates the remaining core flow to ambient pressure to produce thrust.",
        principle: "In a mixed or separate-flow nozzle, exit velocity and pressure set the residual thrust from the core.",
        watch: "Thrust-specific fuel consumption summarises how well the whole cycle turns fuel into thrust." },
    ],
    related: ["ge90-115b", "cfm56-7b27", "leap-1a", "j79-ge-17", "olympus-593", "j58"],
    camera: { position: [5.6, 2.6, 6.4], target: [0, 0, 0] },
  },
  {
    id: "liquid", name: "Gas-generator liquid rocket", family: "chemical_rocket", category: ["liquid_rocket"],
    summary: "Fuel and oxidizer are pumped into a combustion chamber and expanded through a converging-diverging nozzle. Everything needed for combustion is carried on board, so it works in vacuum.",
    flowNote: "Numbered along the propellant path, tanks to exhaust",
    components: [
      { id: "feedlines", name: "Propellant feed lines", role: "Carry fuel and oxidizer from the vehicle tanks to the pumps and on to the injector.",
        principle: "Line pressure must stay above the propellant vapour pressure to avoid cavitation in the pumps." },
      { id: "turbopump", name: "Turbopump", role: "Raises propellant pressure so the chamber can run at high pressure without heavy pressurised tanks.",
        principle: "A turbine on the same shaft drives the pumps. Higher chamber pressure allows a smaller engine for the same thrust.",
        watch: "Chamber pressure in the database tracks turbopump capability across eras." },
      { id: "gasgen", name: "Gas generator", role: "Burns a small fraction of the propellants to produce turbine drive gas, which is then dumped overboard.",
        principle: "Simple and robust, but the dumped gas contributes little thrust. Staged-combustion engines route it into the main chamber instead.",
        watch: "Compare F-1 and Merlin (gas generator) with RD-180 and RS-25 (staged combustion)." },
      { id: "injector", name: "Injector", role: "Atomises and mixes fuel and oxidizer at the head of the chamber in the intended mixture ratio.",
        principle: "Injector design sets combustion efficiency and stability; mixture ratio trades Isp against density and wall temperature." },
      { id: "chamber", name: "Combustion chamber", role: "Contains the high-pressure, high-temperature reaction. Walls are usually regeneratively cooled by the fuel.",
        principle: "Chamber pressure and temperature, with propellant chemistry, set the characteristic velocity c*." },
      { id: "nozzle", name: "Nozzle", role: "Converts thermal energy into directed kinetic energy, choking at the throat and expanding supersonically in the bell.",
        principle: "Isp depends on ambient pressure: a nozzle sized for vacuum is over-expanded at sea level. That is why each engine has separate sea-level and vacuum values.",
        watch: "Area ratio and the gap between sea-level and vacuum Isp make this visible." },
    ],
    related: ["f-1", "merlin-1d", "rs-25", "rd-180", "vulcain-2", "j-2", "be-4"],
    camera: { position: [5.2, 2.2, 5.8], target: [0, 0, 0] },
  },
  {
    id: "solid", name: "Solid rocket motor", family: "chemical_rocket", category: ["solid_rocket"],
    summary: "Fuel and oxidizer are premixed in a solid grain cast inside the motor case. Once ignited, it burns until the propellant is consumed; thrust is shaped by the grain geometry.",
    flowNote: "Numbered from ignition to exhaust",
    components: [
      { id: "igniter", name: "Igniter", role: "Starts combustion by flooding the bore with hot gas and particles along the grain surface." ,
        principle: "Reliable, rapid ignition of the whole exposed surface avoids pressure spikes at start-up." },
      { id: "grain", name: "Propellant grain", role: "The cast propellant. Its bore shape controls how burning surface area, and so thrust, changes over time.",
        principle: "Burn rate depends on chamber pressure. A star-shaped bore gives a roughly neutral or regressive thrust profile.",
        watch: "Burn time is stored for the SLS booster; thrust curves are not yet in the dataset." },
      { id: "liner", name: "Liner and insulation", role: "Bonds the grain to the case and shields the case from combustion heat.",
        principle: "Insulation is sized so that the case stays cool for the full burn." },
      { id: "case", name: "Motor case", role: "Pressure vessel holding the grain; for large boosters it is built in segments and joined in the field.",
        principle: "The case is the motor's main structural mass, so its material drives the mass fraction." },
      { id: "nozzle", name: "Nozzle", role: "Expands the combustion gas. Large boosters use a flexible bearing to gimbal the nozzle for steering.",
        principle: "Same converging-diverging physics as a liquid engine; throat erosion slowly changes performance during the burn." },
    ],
    related: ["sls-five-segment-booster"],
    camera: { position: [5.2, 2.4, 5.6], target: [0, 0, 0] },
  },
  {
    id: "hall", name: "Hall-effect thruster", family: "electric", category: ["hall"],
    summary: "Electrons trapped by a radial magnetic field ionise xenon in an annular channel, and the axial electric field accelerates the ions out. Thrust is small but propellant use is very efficient.",
    flowNote: "Numbered along the propellant path, feed to plume",
    components: [
      { id: "anode", name: "Anode and gas distributor", role: "Feeds xenon evenly into the channel and sets the high-voltage end of the discharge.",
        principle: "Discharge voltage largely sets ion exhaust velocity, and with it specific impulse.",
        watch: "AEPS runs at up to 600 V; compare its Isp with the SPT-100." },
      { id: "channel", name: "Discharge channel", role: "Ceramic annulus where xenon is ionised and accelerated.",
        principle: "Ion bombardment slowly erodes the channel walls; magnetic shielding moves the plasma away from them to extend life." },
      { id: "magnets", name: "Magnetic circuit", role: "Coils and pole pieces create a mostly radial field across the channel exit.",
        principle: "The field traps electrons in an azimuthal Hall current while leaving the heavy ions nearly unaffected." },
      { id: "cathode", name: "Hollow cathode", role: "Supplies electrons for ionisation and neutralises the ion beam so the spacecraft does not charge up.",
        principle: "Without neutralisation, the spacecraft would charge negatively and pull the beam back." },
      { id: "plume", name: "Ion plume", role: "The accelerated xenon ions that carry momentum away.",
        principle: "Efficiency η = F·Isp·g₀ / (2P). AERION calculates it only where thrust, Isp and power share one operating point." },
    ],
    related: ["spt-100", "pps-1350", "aeps"],
    camera: { position: [3.6, 2.4, 4.2], target: [0, 0.3, 0] },
  },
  {
    id: "ion", name: "Gridded ion thruster", family: "electric", category: ["ion"],
    summary: "Xenon is ionised in a discharge chamber and the ions are extracted and accelerated electrostatically by a set of closely spaced grids. It reaches very high Isp at low thrust.",
    flowNote: "Numbered along the propellant path, feed to beam",
    components: [
      { id: "chamber", name: "Discharge chamber", role: "Ionises xenon by electron bombardment from an internal cathode.",
        principle: "Ring-cusp magnets confine electrons and raise ionisation efficiency." },
      { id: "magnets", name: "Ring-cusp magnets", role: "Permanent magnets around the chamber wall form magnetic cusps.",
        principle: "Confinement lengthens the electron path so each electron ionises more atoms before reaching the wall." },
      { id: "grids", name: "Ion optics (grids)", role: "Screen and accelerator grids with thousands of aligned apertures extract and accelerate ions.",
        principle: "The voltage across the grids sets exhaust velocity. Space-charge limits how much current the grids can pass, which caps thrust density.",
        watch: "NEXT-C reaches over 4,000 s Isp; compare thrust with the Hall thrusters." },
      { id: "neutralizer", name: "Neutralizer cathode", role: "Emits electrons into the beam to keep the spacecraft electrically neutral.",
        principle: "Same role as the Hall thruster cathode; failure would stall the thruster by charging." },
      { id: "plume", name: "Ion beam", role: "Collimated, high-velocity xenon ions.",
        principle: "Jet power P = F·Isp·g₀ / 2. Comparing it with input power gives thruster efficiency." },
    ],
    related: ["nstar", "next-c"],
    camera: { position: [3.6, 2.2, 4.4], target: [0, 0.2, 0] },
  },
];

export const MODEL_BY_ID = Object.fromEntries(MODELS.map((m) => [m.id, m])) as Record<ModelId, ModelDef>;
// Only categories a model represents honestly. Turbojets and turboprops share the core shown in the
// turbofan model, with a stated caveat; ramjets, scramjets and hybrids have no model yet.
export const MODEL_FOR_CATEGORY: Record<string, ModelId | undefined> = {
  turbofan: "turbofan", turbojet: "turbofan", turboprop: "turbofan",
  liquid_rocket: "liquid", solid_rocket: "solid", hall: "hall", ion: "ion",
};
export const MODEL_CAVEAT: Record<string, string> = {
  turbojet: "Shown with the turbofan model. A turbojet has the same core but no large fan or bypass duct; afterburning versions add a reheat section before the nozzle.",
  turboprop: "Shown with the turbofan model. A turboprop has the same gas-generator core, but a turbine drives a propeller through a gearbox instead of a ducted fan.",
};

export const GROUPS: { id: string; label: string; categories: string[]; text: string }[] = [
  { id: "chemical", label: "Chemical rocket propulsion", categories: ["liquid_rocket", "solid_rocket", "hybrid_rocket"],
    text: "Energy comes from a chemical reaction between propellants carried on board. High thrust and thrust-to-weight make chemical rockets the only option for launch; Isp is limited by propellant chemistry to roughly a few hundred seconds." },
  { id: "electric", label: "Electric propulsion", categories: ["ion", "hall"],
    text: "Energy comes from an external power source, usually solar arrays, and accelerates a propellant electrically. Isp is many times higher than chemical rockets, but thrust is millinewtons to newtons, so manoeuvres take weeks to months." },
  { id: "air", label: "Air-breathing propulsion", categories: ["turbofan", "turbojet", "turboprop", "ramjet", "scramjet"],
    text: "Oxygen comes from the atmosphere, so only fuel is carried. That gives very high effective Isp, but only inside the atmosphere and within a speed range each cycle is designed for." },
  { id: "emerging", label: "Emerging concepts", categories: [],
    text: "Concepts such as rotating detonation engines, nuclear thermal propulsion and solar sails have published research but few flight-qualified specifications. AERION does not list them until sourced performance data can be stored with provenance." },
];
export const CATEGORY_TEXT: Record<string, string> = {
  liquid_rocket: "Liquid propellants pumped or pressure-fed into a chamber. Throttleable and restartable in many designs.",
  solid_rocket: "Premixed propellant cast into the case. Simple, storable and powerful, but hard to throttle or stop once lit.",
  hybrid_rocket: "A solid fuel grain burned with a liquid or gaseous oxidizer. Throttleable and inherently safer to store, but no verified records are in the dataset yet.",
  ion: "Gridded electrostatic acceleration of ions. Highest Isp of flown thrusters, limited thrust density.",
  hall: "Ions accelerated by an electric field in a magnetised annular channel. Higher thrust per unit power than gridded ion thrusters at lower Isp.",
  turbofan: "A ducted fan driven by a gas-turbine core. The standard engine for subsonic airliners.",
  turbojet: "All intake air passes through the core. Suited to high-speed flight; often fitted with an afterburner.",
  turboprop: "A gas-turbine core driving a propeller. Efficient at lower subsonic speeds; rated in shaft power.",
  ramjet: "No compressor: intake ram pressure compresses the air. Works only once already moving fast.",
  scramjet: "A ramjet whose combustion stays supersonic, for hypersonic flight. Flight data so far come from short research flights.",
};
