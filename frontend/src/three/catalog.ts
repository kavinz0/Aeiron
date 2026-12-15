// Conceptual component descriptions for the procedural models. They explain general,
// textbook-level engineering principles; numbers live only in the sourced database.
export type ModelId = "turbofan" | "turbojet" | "turboprop" | "ramjet" | "scramjet" | "liquid" | "solid" | "hybrid" | "hall" | "ion";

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
  /** Conceptual flow path in world units: where particles enter and leave, the duct radius along the way
   *  (t from 0 to 1), and where energy is added (colour shifts from cool to hot). Electric: no heat point. */
  flow: { path: [number, number, number][]; radius: [number, number][]; heat?: number; speed: [number, number][]; planar?: number };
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
    related: ["ge90-115b", "cfm56-7b27", "leap-1a"],
    camera: { position: [5.6, 2.6, 6.4], target: [0, 0, 0] },
    flow: { path: [[-3.0, 0, 0], [3.4, 0, 0]], radius: [[0, 1.15], [0.2, 0.55], [0.45, 0.45], [0.7, 0.45], [1, 0.25]], heat: 0.5, speed: [[0, 0.8], [0.5, 1], [1, 1.6]] },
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
    flow: { path: [[0, 2.3, 0], [0, -3.0, 0]], radius: [[0, 0.45], [0.29, 0.45], [0.38, 0.26], [0.915, 1.15], [1, 1.25]], heat: 0.05, speed: [[0, 0.4], [0.38, 1], [1, 2.2]] },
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
    flow: { path: [[-2.1, 0, 0], [3.6, 0, 0]], radius: [[0, 0.3], [0.75, 0.35], [0.81, 0.2], [0.965, 0.68], [1, 0.72]], heat: 0.02, speed: [[0, 0.4], [0.81, 1], [1, 2]] },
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
    flow: { path: [[0, -0.05, 0], [0, 2.7, 0]], radius: [[0, 0.6], [0.15, 0.72], [1, 1.6]], speed: [[0, 0.3], [0.15, 1.6], [1, 2]] },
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
    flow: { path: [[0, -0.6, 0], [0, 2.6, 0]], radius: [[0, 0.7], [0.33, 0.88], [1, 1.0]], speed: [[0, 0.15], [0.33, 0.2], [0.37, 2], [1, 2]] },
  },
  {
    id: "turbojet", name: "Afterburning turbojet", family: "air_breathing", category: ["turbojet"],
    summary: "All the air that enters passes through the core. Exhaust leaves fast, which suits supersonic flight; at low speed it wastes energy compared with a turbofan. An afterburner adds a second combustion stage for short bursts of extra thrust.",
    flowNote: "Numbered along the airflow, intake to exhaust",
    components: [
      { id: "inlet", name: "Inlet", role: "Delivers air to the compressor at a speed and uniformity it can accept, across the flight envelope.",
        principle: "At supersonic speed the inlet must slow the flow through shocks; how well it recovers pressure strongly affects installed thrust.",
        watch: "The J58 record keeps installed and uninstalled thrust apart; inlet effects are part of the difference." },
      { id: "compressor", name: "Compressor", role: "Axial stages raise the air pressure before combustion.",
        principle: "Pressure ratio sets cycle efficiency; variable stator vanes keep early turbojets like the J79 from stalling off-design." },
      { id: "combustor", name: "Combustor", role: "Burns fuel continuously in the compressed air.",
        principle: "Heat is added at nearly constant pressure; turbine materials cap how hot the gas can get." },
      { id: "turbine", name: "Turbine", role: "Extracts just enough work to drive the compressor.",
        principle: "Whatever energy the turbine leaves in the gas is available to the nozzle as thrust." },
      { id: "afterburner", name: "Afterburner", role: "Injects and burns more fuel downstream of the turbine, using oxygen the core did not consume.",
        principle: "Raises exhaust temperature and velocity for more thrust at a large cost in fuel consumption.",
        watch: "Dry and max-reheat thrust are stored as separate conditions and are never compared with each other." },
      { id: "nozzle", name: "Variable nozzle", role: "Opens when the afterburner is lit and closes for dry operation.",
        principle: "Matching throat area to the gas flow keeps the engine's operating point stable as exhaust temperature changes." },
    ],
    related: ["j79-ge-17", "j58", "olympus-593"],
    camera: { position: [5.4, 2.4, 6.0], target: [0, 0, 0] },
    flow: { path: [[-3.1, 0, 0], [3.6, 0, 0]], radius: [[0, 0.58], [0.15, 0.55], [0.4, 0.45], [0.6, 0.5], [0.85, 0.55], [0.93, 0.42], [1, 0.5]], heat: 0.46, speed: [[0, 0.8], [0.46, 1], [0.6, 1.2], [1, 2]] },
  },
  {
    id: "turboprop", name: "Turboprop", family: "air_breathing", category: ["turboprop"],
    summary: "A gas-turbine core drives a propeller through a reduction gearbox. Almost all of the useful output is shaft power; the exhaust adds a little residual thrust. Efficient at lower subsonic speeds.",
    flowNote: "Numbered from the propeller back along the core airflow",
    components: [
      { id: "propeller", name: "Propeller", role: "Accelerates a large mass of air by a small amount, producing most of the thrust.",
        principle: "Like a very high-bypass fan without a duct. Tip speed limits it to lower flight speeds.",
        watch: "Turboprops are rated in shaft power, not thrust. Compare them by power and brake-specific fuel consumption." },
      { id: "gearbox", name: "Reduction gearbox", role: "Converts high turbine shaft speed to the slower speed an efficient propeller needs.",
        principle: "Gearbox mass and losses are part of why turboprops are rated at the shaft." },
      { id: "compressor", name: "Compressor", role: "Raises the pressure of the core air.",
        principle: "Same Brayton-cycle role as in any gas turbine." },
      { id: "combustor", name: "Combustor", role: "Burns fuel in the compressed air.",
        principle: "Heat addition at nearly constant pressure." },
      { id: "turbine", name: "Turbine", role: "Extracts most of the gas energy as shaft work for both the compressor and the propeller.",
        principle: "Compared with a turbojet, far more work is taken out here and far less is left for jet thrust." },
      { id: "exhaust", name: "Exhaust", role: "Releases the remaining gas with modest velocity.",
        principle: "Residual jet thrust is small; some ratings quote equivalent shaft power that includes it." },
    ],
    related: ["t56-a-14"],
    camera: { position: [5.6, 2.6, 6.4], target: [0, 0, 0] },
    flow: { path: [[-2.3, 0, 0], [2.5, 0, 0]], radius: [[0, 0.42], [0.4, 0.36], [0.6, 0.42], [1, 0.4]], heat: 0.45, speed: [[0, 0.7], [0.45, 1], [1, 1.2]] },
  },
  {
    id: "ramjet", name: "Ramjet", family: "air_breathing", category: ["ramjet"],
    summary: "No compressor and no turbine. Forward speed alone compresses the air in the inlet, so a ramjet produces no thrust at rest and needs a booster to reach its operating speed.",
    flowNote: "Numbered along the airflow, intake to exhaust",
    components: [
      { id: "inlet", name: "Inlet and centrebody", role: "Captures air and slows it through a system of shocks set up by the spike.",
        principle: "Ram compression replaces the compressor. Pressure recovery falls as Mach number rises." },
      { id: "diffuser", name: "Diffuser", role: "Slows the air further to low subsonic speed before combustion.",
        principle: "Slower air gives the flame time and a stable place to burn." },
      { id: "injectors", name: "Fuel injectors", role: "Spray fuel across the duct ahead of the flameholders.",
        principle: "Mixing must happen within a short length at high flow speed." },
      { id: "flameholders", name: "Flameholders", role: "V-gutter rings create recirculation zones that anchor the flame.",
        principle: "Without a sheltered low-speed region the flame would blow out downstream." },
      { id: "combustor", name: "Combustion chamber", role: "Burns the fuel-air mixture at subsonic speed.",
        principle: "Heat addition at low Mach number; above roughly Mach 5–6 slowing the air this much makes it too hot, which is why scramjets exist." },
      { id: "nozzle", name: "Convergent-divergent nozzle", role: "Accelerates the hot gas back to supersonic exit speed.",
        principle: "Thrust is the difference between exit and inlet momentum flux, so exit speed must exceed flight speed." },
    ],
    related: [],
    camera: { position: [5.6, 2.4, 6.2], target: [0, 0, 0] },
    flow: { path: [[-3.4, 0, 0], [3.4, 0, 0]], radius: [[0, 0.65], [0.25, 0.5], [0.6, 0.6], [0.8, 0.4], [1, 0.62]], heat: 0.47, speed: [[0, 1.6], [0.3, 0.7], [0.65, 0.9], [1, 2]] },
  },
  {
    id: "scramjet", name: "Scramjet (airframe-integrated)", family: "air_breathing", category: ["scramjet"],
    summary: "A supersonic-combustion ramjet. The vehicle's forebody is the inlet and its afterbody is the nozzle; air stays supersonic through the combustor. Flight data come from short research flights such as X-43A and X-51A.",
    flowNote: "Numbered along the airflow under the vehicle, nose to tail",
    components: [
      { id: "forebody", name: "Forebody compression ramp", role: "The underside of the nose turns the air through oblique shocks, compressing it before the engine.",
        principle: "External compression uses the vehicle itself as the first part of the inlet." },
      { id: "isolator", name: "Inlet and isolator", role: "A constant-area duct that contains the shock train and keeps combustor pressure from upsetting the inlet.",
        principle: "Prevents the inlet from 'unstarting' when combustion raises pressure downstream." },
      { id: "injectors", name: "Fuel injectors", role: "Inject fuel into a supersonic stream; X-43A used hydrogen, X-51A hydrocarbon fuel.",
        principle: "The fuel must mix and burn within about a millisecond of residence time." },
      { id: "combustor", name: "Supersonic combustor", role: "Burns fuel while the flow remains supersonic.",
        principle: "Keeping the flow supersonic avoids the extreme static temperatures that a ramjet's subsonic combustor would face at hypersonic speed." },
      { id: "nozzle", name: "Afterbody nozzle", role: "The rear underside expands the exhaust; the open lower side lets ambient pressure shape the jet.",
        principle: "A single-expansion ramp nozzle trades some efficiency for integration with the airframe." },
    ],
    related: ["x-43a", "sjy61-x-51a"],
    camera: { position: [4.6, 3.0, 6.0], target: [0, -0.2, 0] },
    flow: { path: [[-3.4, -0.05, 0], [-0.8, -0.38, 0], [1.4, -0.38, 0], [3.4, -0.2, 0]], radius: [[0, 0.3], [0.36, 0.15], [0.69, 0.15], [1, 0.4]], planar: 0.5, heat: 0.45, speed: [[0, 2], [0.36, 1.6], [1, 2.2]] },
  },
  {
    id: "hybrid", name: "Hybrid rocket motor", family: "chemical_rocket", category: ["hybrid_rocket"],
    summary: "A liquid or gaseous oxidizer flows through a port in a solid fuel grain. The two propellants are stored apart, so the motor can be throttled and shut down by controlling the oxidizer valve.",
    flowNote: "Numbered from the oxidizer tank to the nozzle exit",
    components: [
      { id: "tank", name: "Oxidizer tank and valve", role: "Stores the liquid or gaseous oxidizer and meters it to the injector.",
        principle: "Thrust is controlled by oxidizer flow alone, which is why hybrids can throttle and restart." },
      { id: "injector", name: "Injector", role: "Sprays the oxidizer into the head end of the fuel port.",
        principle: "Atomisation and distribution set how evenly the grain burns." },
      { id: "grain", name: "Fuel grain", role: "Solid fuel lining the case, with one or more ports for the oxidizer flow.",
        principle: "Fuel vaporises from the port wall into a diffusion flame; regression rate depends on oxidizer mass flux and is typically slow, the main design challenge." },
      { id: "postchamber", name: "Post-combustion chamber", role: "Gives fuel-rich and oxidizer-rich gases room to finish mixing and burning.",
        principle: "Improves combustion efficiency before the gas reaches the throat." },
      { id: "nozzle", name: "Nozzle", role: "Expands the combustion gas to produce thrust.",
        principle: "Same role as in liquid and solid rockets: choke at the throat, expand supersonically in the bell." },
    ],
    related: [],
    camera: { position: [5.4, 2.4, 6.0], target: [0, 0, 0] },
    flow: { path: [[-1.2, 0, 0], [3.5, 0, 0]], radius: [[0, 0.18], [0.55, 0.22], [0.65, 0.45], [0.73, 0.17], [0.94, 0.6], [1, 0.65]], heat: 0.05, speed: [[0, 0.3], [0.55, 0.6], [0.73, 1], [1, 2]] },
  },
];

export const MODEL_BY_ID = Object.fromEntries(MODELS.map((m) => [m.id, m])) as Record<ModelId, ModelDef>;
// Every database category has its own conceptual model. Models are procedural and generic: they show
// how an architecture works, not the geometry of any one engine.
export const MODEL_FOR_CATEGORY: Record<string, ModelId | undefined> = {
  turbofan: "turbofan", turbojet: "turbojet", turboprop: "turboprop", ramjet: "ramjet", scramjet: "scramjet",
  liquid_rocket: "liquid", solid_rocket: "solid", hybrid_rocket: "hybrid", hall: "hall", ion: "ion",
};
export const MODEL_CAVEAT: Record<string, string> = {
  ramjet: "No ramjet records are in the dataset yet, so this model has no linked data.",
  hybrid_rocket: "No hybrid rocket records are in the dataset yet, so this model has no linked data.",
  scramjet: "The X-43A and X-51A were research vehicles with different layouts; this model shows the shared principle only.",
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
