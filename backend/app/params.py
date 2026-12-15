"""Parameter registry: what each stored parameter means and how it is measured."""
PARAMETERS: dict[str, dict] = {
    "thrust": {"label": "Thrust", "quantity": "force", "sortable": True,
               "help": "Force produced. Always read with its condition: sea level, vacuum, static take-off or an operating point."},
    "isp": {"label": "Specific impulse", "quantity": "time", "sortable": True,
            "help": "Impulse per unit weight of propellant, Isp = F / (ṁ·g₀). Depends on ambient pressure for rockets."},
    "mass": {"label": "Mass", "quantity": "mass", "sortable": True,
             "help": "Engine mass as published. Dry unless the note says otherwise; motors may list loaded mass."},
    "power": {"label": "Power", "quantity": "power", "sortable": True,
              "help": "Electrical input power (electric thrusters) or shaft power (turboprops)."},
    "chamber_pressure": {"label": "Chamber pressure", "quantity": "pressure", "sortable": False,
                         "help": "Combustion chamber stagnation pressure."},
    "efficiency": {"label": "Thruster efficiency", "quantity": "ratio", "sortable": False,
                   "help": "Fraction of input power that ends up as exhaust kinetic power."},
    "bypass_ratio": {"label": "Bypass ratio", "quantity": "ratio", "sortable": False,
                     "help": "Mass flow through the bypass duct divided by core mass flow."},
    "overall_pressure_ratio": {"label": "Overall pressure ratio", "quantity": "ratio", "sortable": False,
                               "help": "Compressor delivery pressure over inlet pressure."},
    "mixture_ratio": {"label": "Mixture ratio (O/F)", "quantity": "ratio", "sortable": False,
                      "help": "Oxidizer-to-fuel mass ratio."},
    "area_ratio": {"label": "Nozzle area ratio", "quantity": "ratio", "sortable": False,
                   "help": "Nozzle exit area over throat area."},
    "tsfc": {"label": "Thrust-specific fuel consumption", "quantity": "tsfc", "sortable": False,
             "help": "Fuel mass flow per unit thrust. Lower is more efficient at that condition."},
    "bsfc": {"label": "Power-specific fuel consumption", "quantity": "bsfc", "sortable": False,
             "help": "Fuel mass flow per unit shaft power."},
    "burn_time": {"label": "Burn time", "quantity": "time", "sortable": False, "help": "Duration of a firing."},
    "mach": {"label": "Flight Mach number", "quantity": "ratio", "sortable": False,
             "help": "Flight speed over local speed of sound, as achieved in a documented flight."},
    "discharge_voltage": {"label": "Discharge voltage", "quantity": "voltage", "sortable": False,
                          "help": "Anode-to-cathode potential of a Hall thruster."},
    "fan_diameter": {"label": "Fan diameter", "quantity": "length", "sortable": False, "help": "Fan tip diameter."},
    "length": {"label": "Length", "quantity": "length", "sortable": False, "help": "Overall length."},
}

CONDITIONS = {
    "sea_level": "Sea level", "vacuum": "Vacuum", "altitude": "Altitude",
    "static_takeoff": "Static take-off rating", "max_reheat": "Maximum with afterburner",
    "dry": "Maximum dry (no afterburner)", "cruise": "Cruise", "flight": "Achieved in flight",
    "operating_point": "Electric operating point", "unspecified": "Not specified by source",
}

KINDS = {
    "published": "Officially published by the developer, operator or regulator",
    "measured": "Measured in a documented test and published by the tester",
    "reported": "Independently reported by a secondary source",
    "calculated": "Calculated by AERION from other stored values",
    "estimated": "Estimated; approximate or bounded value",
    "simulated": "Output of a model or simulation",
}

FAMILIES = {"chemical_rocket": "Chemical rocket", "electric": "Electric propulsion", "air_breathing": "Air-breathing"}
CATEGORIES = {
    "liquid_rocket": ("chemical_rocket", "Liquid rocket"),
    "solid_rocket": ("chemical_rocket", "Solid rocket"),
    "hybrid_rocket": ("chemical_rocket", "Hybrid rocket"),
    "ion": ("electric", "Gridded ion"),
    "hall": ("electric", "Hall-effect"),
    "turbofan": ("air_breathing", "Turbofan"),
    "turbojet": ("air_breathing", "Turbojet"),
    "turboprop": ("air_breathing", "Turboprop"),
    "ramjet": ("air_breathing", "Ramjet"),
    "scramjet": ("air_breathing", "Scramjet"),
}
STATUSES = {"in_service": "In service", "flight_proven": "Flight-proven", "retired": "Retired",
            "development": "In development", "experimental": "Experimental flight"}
