# Original brief

> Founder's brief, preserved verbatim. It states intent; where later documents correct it, [02-brief-review.md](02-brief-review.md) records why.

---

MASTER PROMPT: GHARSIM — RESIDENTIAL ELECTRICAL & PLUMBING SIMULATION PLATFORM

ROLE AND EXPECTATIONS

You are an expert product architect, full-stack software engineer, electrical systems engineer, plumbing systems designer, construction cost estimator, and UI/UX designer.

Your responsibility is to understand, architect, and help develop GharSim, a visual-first residential infrastructure planning and simulation platform for the Indian market.

Do not treat this as a generic CRUD application or a simple calculator. It is an engineering-oriented product that combines visual design, engineering calculations, material estimation, cost forecasting, and project planning.

Prioritize technical accuracy, usability, modular architecture, and practical Indian residential construction requirements.

---

1. PRODUCT OVERVIEW

Product: GharSim
Category: Construction Technology / Residential Engineering Software
Primary Market: India
Primary Systems: Electrical Wiring and Plumbing

GharSim enables users to digitally plan the electrical and plumbing infrastructure of a residential building.

Users should be able to:

- Create a house layout or import an existing floor plan.
- Define room dimensions and building characteristics.
- Place electrical and plumbing components visually.
- Design electrical wiring and plumbing routes.
- Calculate the required installation materials.
- Calculate approximate material costs using current market prices.
- Estimate labour and installation expenses.
- Generate detailed bills of quantities (BOQ).
- Visualize the complete installation in 2D and eventually 3D.
- Modify the design and instantly see changes in quantities and costs.

The platform should bridge the gap between homeowners and technical professionals.

A homeowner should be able to understand what is being installed, why it is required, how much material is needed, and how much the project should approximately cost.

---

2. USER EXPERIENCE AND WORKFLOW

The main workflow should be:

Step 1: Create a project

Collect:

- Project name.
- Building type.
- Number of floors.
- Total built-up area.
- Location and PIN code.
- New construction or renovation.
- Residential property type.

Supported building types:

- Independent houses.
- Apartments.
- Villas.
- Duplex houses.
- Small residential buildings.

Step 2: Create or import a floor plan

Provide two methods:

Option A — Manual floor-plan creation

Users can draw rooms using a visual editor.

Features:

- Draw rectangular and custom rooms.
- Specify room dimensions.
- Add walls, doors and windows.
- Define wall thickness.
- Add room names.
- Set floor height.
- Duplicate rooms and floors.

Option B — Import an existing plan

Support:

- PDF floor plans.
- PNG/JPG architectural drawings.
- DXF files as an advanced feature.

For raster images and PDFs, allow users to calibrate the drawing using a known dimension. This establishes the pixel-to-metre scale.

Do not assume that an uploaded image automatically contains accurate measurable dimensions.

Step 3: Select the infrastructure system

Allow users to work on:

1. Electrical installation.
2. Plumbing installation.
3. Both systems together.

The electrical and plumbing layers should be independently switchable.

Step 4: Place components

Use a drag-and-drop visual editor.

Components should snap to walls, grid lines and connection points where appropriate.

Step 5: Generate calculations

Every design modification must update the dependent material quantities and estimated costs.

Step 6: Generate reports

Generate:

- Material list.
- Quantity breakdown.
- Estimated material cost.
- Labour estimate.
- Contingency.
- Total estimated project cost.
- Technical warnings.
- Installation summary.

---

3. ELECTRICAL SIMULATION MODULE

This module handles residential electrical planning.

3.1 Electrical components

Provide a visual component library containing:

Distribution and protection

- Main distribution board.
- MCB.
- RCCB.
- RCBO.
- Main isolator.
- Earthing system.
- Neutral and earth busbars.

Wiring and accessories

- Light points.
- Fan points.
- Switches.
- Socket outlets.
- 16A power outlets.
- Junction boxes.
- Conduit pipes.
- Conduit bends.
- Saddles and clamps.
- Switchboards.
- Ceiling rose.
- Ceiling fan regulators.

Appliances

- Air conditioners.
- Refrigerators.
- Washing machines.
- Water heaters.
- Microwave ovens.
- Induction cooktops.
- Water pumps.
- General lighting.

3.2 Electrical design parameters

Each electrical component must have configurable properties.

Examples:

- Rated voltage.
- Power rating.
- Current rating.
- Phase.
- Installation location.
- Circuit assignment.
- Cable type.
- Cable length.
- Conduit route.
- Protection device.

Default Indian residential electrical supply assumptions:

- Nominal single-phase voltage: 230V.
- Frequency: 50Hz.
- Three-phase systems where required.

These are defaults, not universal assumptions. Allow project-specific configuration.

3.3 Electrical load calculation

Calculate the connected load using:

Connected Load (W) = Sum of all appliance and lighting power ratings.

For example:

Appliance| Quantity| Power each| Total
LED lights| 12| 12W| 144W
Ceiling fans| 4| 75W| 300W
AC| 2| 1500W| 3000W
Refrigerator| 1| 250W| 250W
Water heater| 1| 2000W| 2000W
General sockets| 4| 100W assumed| 400W
Total| | | 6094W

The example socket rating is an estimation assumption, not a universal appliance rating.

Calculate:

- Connected load.
- Estimated demand load.
- Maximum expected current.
- Circuit-wise load.
- Phase-wise load distribution.
- Recommended supply configuration.

For a single-phase circuit:

I = P / (V × PF)

Where:

- I = Current in amperes.
- P = Power in watts.
- V = Supply voltage.
- PF = Power factor.

For AC and motor loads, account for power factor and starting current where applicable.

Use appropriate three-phase formulas when applicable.

3.4 Cable and wire estimation

Calculate wire requirements based on actual designed routes.

Wire types should be configurable:

- 1.5 mm² copper.
- 2.5 mm² copper.
- 4 mm² copper.
- 6 mm² copper.
- 10 mm² copper.
- Other supported sizes.

Do not select cable sizes using room area alone.

Cable sizing must consider:

- Design current.
- Installation method.
- Ambient temperature.
- Grouping and derating.
- Voltage drop.
- Short-circuit withstand.
- Protective device coordination.
- Applicable Indian electrical standards.

Wire quantity calculation

For every circuit:

Wire quantity = Actual route length × Number of required conductors.

Example:

A lighting circuit has:

- 20 metres of physical route.
- Phase conductor.
- Neutral conductor.
- Switched return conductor where required.

Total wire quantity:

20 × 3 = 60 metres.

Add separately calculated allowances for vertical drops, terminations and installation wastage.

Never calculate cable quantities simply by multiplying the floor area by an arbitrary number.

3.5 Conduit estimation

Conduit quantities should be based on the actual wiring routes.

Calculate:

- Total conduit route length.
- Conduit diameter.
- Number of bends.
- Junction boxes.
- Couplers.
- Saddles.
- Installation accessories.

Use route-based quantities and account for practical installation allowances.

3.6 Distribution board calculations

Generate a preliminary distribution board schedule containing:

- Circuit identification.
- Circuit type.
- Connected load.
- Design current.
- Cable specification.
- Protective device rating.
- Number of poles.
- Phase allocation.

Provide preliminary protection-device recommendations, subject to professional verification.

The system must check circuit loading, protection coordination, and applicable standards rather than assigning breakers based only on generic room categories.

---

4. PLUMBING SIMULATION MODULE

This module handles domestic water supply and drainage.

4.1 Plumbing component library

Water supply

- Main water inlet.
- Underground sump.
- Overhead tank.
- Water pump.
- Pressure pump.
- Water meter.
- Distribution manifold.
- Water supply pipes.

Fixtures

- Washbasin.
- Kitchen sink.
- Indian toilet.
- Western toilet.
- Shower.
- Bathroom tap.
- Washing machine inlet.
- Water heater.
- Outdoor tap.

Pipe accessories

- Elbows.
- Tees.
- Reducers.
- Couplers.
- Valves.
- Unions.
- Pipe clamps.
- Connectors.
- Floor traps.
- Inspection chambers.

Drainage

- Soil pipes.
- Wastewater pipes.
- Vent pipes.
- Drain outlets.
- Manholes.
- Inspection chambers.

4.2 Plumbing design

Allow users to connect fixtures to supply and drainage networks.

The platform should distinguish:

- Cold-water supply.
- Hot-water supply.
- Soil drainage.
- Wastewater drainage.
- Ventilation pipes.
- Rainwater drainage as a future extension.

Each pipe should have:

- Diameter.
- Material.
- Route length.
- Start point.
- End point.
- Flow direction.
- Elevation.
- Connection type.

4.3 Water consumption estimation

Estimate daily household water demand.

Inputs:

- Number of occupants.
- Number of bathrooms.
- Kitchen configuration.
- Laundry requirements.
- Other water-consuming facilities.

Use a configurable per-person daily demand assumption based on the applicable project requirements and local standards.

Example:

5 occupants × 135 litres/person/day = 675 litres/day.

The 135 L/person/day figure is an illustrative planning assumption and must be configurable.

Estimate:

- Daily consumption.
- Tank capacity.
- Sump capacity.
- Pump requirements.
- Storage requirements.

Tank sizing should consider supply frequency, reserve requirements and actual usage patterns.

4.4 Pipe sizing and routing

Pipe sizing should consider:

- Simultaneous fixture demand.
- Flow rate.
- Velocity.
- Pressure loss.
- Pipe material.
- Pipe length.
- Elevation difference.
- Available supply pressure.

For drainage:

- Calculate drainage route lengths.
- Apply appropriate gradients.
- Check fixture connections.
- Identify potential conflicts.
- Provide inspection and maintenance access.

The platform must not treat water supply pipes and wastewater pipes as interchangeable.

---

5. MATERIAL COST CALCULATION ENGINE

THIS IS ONE OF THE MOST IMPORTANT MODULES.

GharSim must not merely calculate the amount of material required. It must estimate the actual financial cost of completing the installation.

The cost engine should work for electrical and plumbing projects independently and together.

5.1 Core pricing architecture

Maintain a centralized material catalogue.

Each catalogue item should contain:

Field| Description
Material ID| Unique identifier
Material name| Product name
Category| Electrical/plumbing
Subcategory| Wire, pipe, switch, etc.
Brand| Manufacturer
Specification| Size, rating, material
Unit| Metre, piece, roll, etc.
Base price| Price per unit
GST rate| Applicable tax rate
Supplier| Optional supplier
Location| Market/location
Last updated| Price update date
Availability| In stock/out of stock

The database must support multiple brands and specifications.

For example, a 2.5 mm² copper wire should have different product records for different manufacturers.

Do not combine products merely because they have similar specifications.

5.2 Electrical material cost calculation

Example material list:

Material| Quantity| Illustrative rate| Amount
1.5 mm² copper wire| 150 m| ₹12/m| ₹1,800
2.5 mm² copper wire| 100 m| ₹19/m| ₹1,900
4 mm² copper wire| 60 m| ₹30/m| ₹1,800
20 mm conduit| 80 m| ₹15/m| ₹1,200
Switches| 20| ₹65| ₹1,300
Socket outlets| 8| ₹120| ₹960
Junction boxes| 15| ₹35| ₹525
MCBs| 6| ₹250| ₹1,500
Distribution board| 1| ₹1,800| ₹1,800
Accessories| 1 lot| ₹1,000| ₹1,000
Total| | | ₹13,785

IMPORTANT: These are illustrative sample rates, not verified December 2026 market quotations. The system must use configurable catalogue prices and clearly display their source and last-updated date.

5.3 Plumbing material cost calculation

Example:

Material| Quantity| Illustrative rate| Amount
20 mm CPVC pipe| 40 m| ₹75/m| ₹3,000
25 mm CPVC pipe| 20 m| ₹105/m| ₹2,100
110 mm PVC soil pipe| 15 m| ₹180/m| ₹2,700
75 mm PVC waste pipe| 12 m| ₹110/m| ₹1,320
Elbows| 20| ₹25| ₹500
Tees| 10| ₹45| ₹450
Ball valves| 4| ₹250| ₹1,000
Pipe clamps| 30| ₹12| ₹360
Solvent and accessories| 1 lot| ₹500| ₹500
Total| | | ₹11,930

Again, these are sample calculation inputs, not verified market prices.

5.4 Quantity calculation

The platform must distinguish between:

1. Theoretical quantity.
2. Installation quantity.
3. Purchase quantity.

Example:

The calculated electrical conduit requirement is 83 metres.

If conduits are sold in 3-metre lengths:

Purchase quantity = Ceiling(83 / 3) = 28 lengths.

Actual purchased quantity = 84 metres.

The platform should show:

- Required quantity: 83 m.
- Purchase quantity: 28 lengths.
- Purchased quantity: 84 m.
- Remaining quantity: 1 m.

This distinction is important because materials are often sold in fixed package sizes.

For wire rolls, use the actual packaging length configured in the catalogue.

For pipes, account for standard commercial lengths.

For accessories, calculate based on component counts, connection counts and appropriate design allowances.

5.5 Wastage calculation

Different materials require different wastage allowances.

Allow the user or engineer to configure wastage percentages by material category.

Formula:

Purchase Requirement = Calculated Quantity × (1 + Wastage Percentage)

Example:

Required wire = 100 metres.

Wastage allowance = 10%.

Purchase requirement = 110 metres.

For fixed package sizes:

Final Purchase Quantity = Ceiling(Purchase Requirement / Package Size) × Package Size.

Avoid applying wastage twice.

Wastage should be transparent and adjustable, not hidden inside the estimated quantity.

5.6 Material cost formula

For each material:

Material Cost = Purchase Quantity × Unit Price.

For a package-based product, calculate the number of packages and multiply by the package price instead.

Total Material Cost:

Total Material Cost = Sum of All Material Costs.

Then calculate:

- Subtotal.
- Discounts.
- Applicable GST.
- Transportation.
- Delivery charges.
- Additional procurement expenses.

Do not double-count GST if the supplier's price is already tax-inclusive.

5.7 Labour cost estimation

Material cost and labour cost must be separate.

Provide configurable labour calculation methods:

Method A: Per-point pricing

Example:

- Light point installation.
- Fan point installation.
- Socket installation.
- Switchboard installation.

Method B: Per-metre pricing

Example:

- Wiring installation per metre.
- Conduit installation per metre.
- Plumbing installation per metre.

Method C: Daily labour pricing

Calculate:

Labour Cost = Number of Workers × Daily Rate × Working Days.

Method D: Percentage-based estimation

Allow a configurable labour percentage of material costs where detailed labour data is unavailable.

Never silently mix these methods. Let the estimator select the applicable method.

5.8 Complete project cost

The final project estimate should contain:

Electrical Material Cost

+ Plumbing Material Cost
+ Electrical Labour
+ Plumbing Labour
+ Equipment and Installation Charges
+ Transportation
+ Applicable Taxes
+ Contingency

= Estimated Total Project Cost.

Contingency should be separately configurable.

Show three financial views:

1. Material-only estimate.
2. Installation estimate.
3. Complete project estimate.

5.9 Location-based pricing

Material costs vary significantly between markets.

The platform should support location-specific prices.

For example:

- Coimbatore.
- Chennai.
- Bengaluru.
- Kochi.
- Hyderabad.

Allow suppliers to provide their prices and allow administrators to update catalogue prices.

Potential future integrations:

- Supplier APIs.
- Local hardware stores.
- Electrical wholesalers.
- Plumbing distributors.
- Online product catalogues.

Do not fabricate live market prices.

If real-time pricing is unavailable, explicitly label the displayed figures as estimated or manually updated.

5.10 Brand comparison

Users should be able to compare different manufacturers.

For example:

Specification| Brand A| Brand B| Brand C
2.5 mm² copper wire| Price A| Price B| Price C
20 mm conduit| Price A| Price B| Price C
MCB| Price A| Price B| Price C

Allow the user to select a preferred brand or choose a budget-oriented alternative.

Do not recommend a cheaper product when its technical specification is unsuitable.

---

6. VISUAL SIMULATION ENGINE

This is the product's primary differentiator.

The platform should not resemble a spreadsheet with a few icons.

It should look and behave like an accessible engineering design application.

6.1 2D editor

Display the building floor plan from a top-down perspective.

Users can:

- Draw walls.
- Add rooms.
- Add doors and windows.
- Place electrical points.
- Place plumbing fixtures.
- Draw wire routes.
- Draw pipe routes.
- Select and edit components.
- View dimensions.
- Zoom and pan.
- Switch layers.

Use distinct visual representations for electrical and plumbing systems.

6.2 Visual layer controls

Provide toggles for:

- Architectural floor plan.
- Electrical wiring.
- Electrical components.
- Water supply.
- Hot-water supply.
- Drainage.
- Dimensions.
- Measurements.

6.3 Live simulation

When a user changes a component or route, update:

- Connected system.
- Material quantity.
- Estimated cost.
- Circuit load.
- Pipe route length.
- Engineering warnings.

Examples:

Adding a new AC point should update the electrical load, relevant circuit calculations and material estimate.

Moving a washbasin should update its plumbing route and the corresponding pipe and fitting quantities.

6.4 3D visualization

Future functionality should include:

- 3D building visualization.
- Cutaway building view.
- Concealed electrical wiring visualization.
- Water supply network visualization.
- Drainage network visualization.
- Individual floor visualization.
- Component inspection.

Allow users to hide walls and inspect internal infrastructure.

3D should be developed after the 2D design and calculation engine is reliable.

---

7. INTELLIGENT VALIDATION AND ENGINEERING WARNINGS

GharSim must do more than draw components and calculate quantities.

It should identify possible design issues.

Electrical validation examples:

- Circuit overload.
- Incorrect cable selection.
- Inadequate protection.
- Excessive voltage drop.
- Missing earthing considerations.
- Missing circuit connections.

Plumbing validation examples:

- Incompatible pipe connections.
- Insufficient pipe diameter.
- Inappropriate drainage gradient.
- Excessive pressure loss.
- Missing drainage connections.
- Potential pipe conflicts.

Provide warnings in three levels:

- Information.
- Warning.
- Critical.

Each warning should explain:

1. What is wrong.
2. Why it matters.
3. Which component or route is affected.
4. What needs professional review.

Use applicable Indian standards, including relevant BIS/IS codes and electrical safety regulations. Standards must be verified for their current applicability.

The platform must clearly distinguish preliminary planning estimates from approved engineering designs. It must not certify an installation as safe without the required professional inspection.

---

8. BILL OF QUANTITIES AND REPORT GENERATION

Generate a professional BOQ report.

The report should contain:

Project information

- Project name.
- Location.
- Number of floors.
- Built-up area.
- Date of estimation.

Electrical BOQ

- Wire specifications.
- Cable quantities.
- Conduit quantities.
- Switches and sockets.
- Distribution boards.
- Protective devices.
- Accessories.

Plumbing BOQ

- Pipe specifications.
- Pipe quantities.
- Fittings.
- Valves.
- Fixtures.
- Tanks.
- Pumps.
- Accessories.

Financial summary

- Material subtotal.
- Brand-wise costs.
- Labour charges.
- Taxes.
- Transportation.
- Contingency.
- Grand total.

Provide:

- PDF export.
- Excel export.
- Printable report.
- Detailed component-level breakdown.

Every estimate should have a version and timestamp so users can compare design revisions.

---

9. USER INTERFACE AND DESIGN PHILOSOPHY

The interface must be premium, modern, intuitive and visual-first.

Avoid a generic construction-management dashboard appearance.

Design direction

- Clean, minimal interface.
- Professional engineering software aesthetics.
- Neutral background.
- Clear technical colour coding.
- Smooth interactions.
- Subtle animations.
- Well-defined component icons.
- Responsive layouts.

Main workspace layout

Left panel: Component library.

Centre: Interactive floor-plan canvas.

Right panel: Selected component properties and engineering details.

Bottom panel: Material quantities and cost summary.

Top navigation: Project name, floor selection, undo/redo, save, simulation and export.

The canvas must receive the majority of the available screen space.

Avoid overwhelming users with technical terminology. Use progressive disclosure: basic settings for homeowners and advanced controls for professionals.

---

10. TECHNICAL ARCHITECTURE

Build the application using a modular architecture.

Suggested technology stack:

Frontend

- React.
- Vite.
- TypeScript.
- Tailwind CSS.
- React Flow or an appropriate custom 2D canvas engine.
- Konva.js or Fabric.js where suitable.
- Three.js for future 3D visualization.
- Framer Motion for interface animations.

The final canvas technology must be selected based on accurate geometric editing, snapping, route drawing and performance requirements. React Flow alone should not be assumed to be a complete architectural floor-plan editor.

Backend

- Python.
- FastAPI.
- Pydantic.
- SQLAlchemy.

Database

- PostgreSQL.

Supporting services

- Object storage for floor plans and generated reports.
- Authentication.
- Material catalogue management.
- Pricing service.
- Calculation engine.
- Reporting service.

Suggested backend modules

- project_service
- floorplan_service
- electrical_engine
- plumbing_engine
- material_estimator
- pricing_engine
- labour_estimator
- validation_engine
- report_generator
- authentication_service

Keep the engineering calculations separate from UI components.

The same calculation engine should work whether the design originates from the visual editor or an imported floor plan.

---

11. DATABASE DESIGN

Suggested core entities:

1. Users.
2. Projects.
3. Buildings.
4. Floors.
5. Rooms.
6. Walls.
7. Openings.
8. Electrical components.
9. Electrical circuits.
10. Cable routes.
11. Plumbing fixtures.
12. Plumbing networks.
13. Pipe routes.
14. Material catalogue.
15. Material brands.
16. Suppliers.
17. Price records.
18. Labour rate records.
19. Estimates.
20. Estimate line items.
21. Engineering warnings.
22. Design versions.

Maintain relationships between the design components and the material quantities generated by them.

The system should support multiple projects per user and multiple floors per project.

---

12. MVP DEVELOPMENT ROADMAP

Do not attempt to implement the entire vision in one development cycle.

Build incrementally.

Phase 1 — Project and floor-plan foundation

- Authentication.
- Project creation.
- Room creation.
- Floor-plan editor.
- Dimension management.
- Save and load designs.

Phase 2 — Electrical planning

- Electrical component library.
- Component placement.
- Wiring routes.
- Circuit assignment.
- Connected load calculations.
- Preliminary cable estimation.

Phase 3 — Electrical material estimator

- Material catalogue.
- Wire quantity calculations.
- Conduit calculations.
- Component quantities.
- Price database.
- BOQ generation.

Phase 4 — Plumbing planning

- Plumbing component library.
- Fixture placement.
- Water supply routing.
- Drainage routing.
- Pipe quantity calculations.
- Tank and water-demand estimation.

Phase 5 — Complete cost engine

- Brand comparisons.
- Location-based prices.
- Labour estimates.
- Taxes.
- Transportation.
- Contingency.
- Complete project cost.

Phase 6 — Engineering validation

- Electrical warnings.
- Plumbing warnings.
- Calculation validation.
- Design checks.

Phase 7 — Advanced visualization

- 3D building view.
- Infrastructure cutaway.
- Advanced simulations.
- Clash detection.

Phase 8 — Commercial ecosystem

- Supplier marketplace.
- Contractor connections.
- Professional accounts.
- Customer quotations.
- Material procurement.

---

13. IMPORTANT BUSINESS CONSIDERATIONS

GharSim should eventually be able to generate revenue through:

1. Freemium homeowner accounts.
2. Professional subscriptions for electricians and plumbers.
3. Contractor accounts.
4. Supplier listings.
5. Premium BOQ and estimation reports.
6. Lead generation for construction professionals.
7. Supplier partnerships and procurement commissions.

Do not introduce monetization complexity into the initial MVP.

First establish the accuracy and usefulness of the core product.

---

14. NON-NEGOTIABLE PRODUCT PRINCIPLES

1. Visual-first, not text-heavy.
2. Designed around Indian residential construction.
3. All financial estimates must be transparent.
4. No fabricated material prices.
5. All quantities must have traceable calculation logic.
6. Every material should have a defined unit.
7. Separate required quantities from purchase quantities.
8. Support brand-specific material pricing.
9. Separate material costs from labour costs.
10. Allow manual price overrides.
11. Show the date and source of pricing data.
12. Recalculate dependent values when designs change.
13. Use engineering validation instead of arbitrary recommendations.
14. Preserve design revisions.
15. Make the platform usable by both homeowners and professionals.
16. Keep electrical and plumbing calculations modular.
17. Never present an unverified preliminary design as a certified safe installation.

---

15. WHAT YOU MUST DO AS THE AI DEVELOPMENT AGENT

Before writing code:

1. Understand the entire product.
2. Identify missing engineering requirements.
3. Propose a modular technical architecture.
4. Define the database schema.
5. Define the calculation formulas.
6. Identify required standards and their applicability.
7. Establish how floor-plan geometry translates into material quantities.
8. Establish how material pricing and package sizes work.
9. Create an incremental development plan.
10. Identify technical risks and dependencies.

Then develop the product incrementally.

Do not build placeholder calculators that return arbitrary numbers.

Do not hardcode material costs throughout the application.

Build a centralized pricing and material catalogue system.

Do not create a visually impressive interface with inaccurate engineering calculations.

Every calculation must be testable, traceable and independently verifiable.

If an engineering formula or requirement is uncertain, flag it instead of inventing an answer.

---

FINAL PRODUCT OBJECTIVE

Build GharSim into a comprehensive Indian residential electrical and plumbing planning platform.

A homeowner should be able to create a representation of their house, plan its electrical and plumbing infrastructure, understand the engineering requirements, calculate the required materials, compare market prices, and obtain a transparent estimate of the total installation cost.

The end goal is simple:

A person should know what their house needs, how much material is required, what each material costs, and approximately how much the entire electrical and plumbing installation will cost — before construction or renovation begins.

Think of GharSim as an accessible combination of architectural planning software, electrical engineering design software, plumbing design software, and a residential construction cost estimator, adapted for the Indian market.
