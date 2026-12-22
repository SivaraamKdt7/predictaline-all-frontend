def full_marketing(d,h,p,bullets,table,page):
    h(d,'Digital twin monitoring in day to day operations')
    h(d,'From an asset list to an equipment picture',2)
    p(d,'A useful digital twin starts with the identity of the physical asset. PredictaLine organizes sites, areas, work centers, machines, components, and sensors into a connected hierarchy. This gives every reading and alert a location and a responsible equipment item. The relationship graph in the current frontend allows users to follow those links. The 3D viewer provides a visual model when a suitable equipment file is supplied. Together, these views make it easier to understand where a signal came from and what nearby components may also matter.')
    h(d,'Live condition in context',2)
    p(d,'When live telemetry is configured, a digital twin monitoring experience can bring the latest readings and their trends into the same asset context. A user should be able to select a machine, see which sensors are current, examine recent vibration or temperature behavior, and notice an alert without searching in another system. It should also be clear when a reading is delayed or unavailable. The existing frontend demonstrates the hierarchy and model views; the degree of live overlay available to a customer must be confirmed during deployment.')
    h(d,'How a maintenance team would use it',2)
    p(d,'A shift supervisor notices an at-risk machine on the fleet view. A reliability engineer opens the asset, checks the signal history, and uses the graph to identify the related motor and bearing sensors. If a 3D model is available, the viewer helps orient the team around the physical equipment. The engineer reviews the ML result alongside the raw measurements and operating state, then recommends inspection if the evidence is credible. The planner chooses a suitable window and records the outcome. This workflow joins monitoring, analysis, and maintenance planning while keeping the human decision visible.')
    h(d,'Why asset context matters commercially',2)
    p(d,'Many industrial systems can display a measurement. PredictaLine’s market story is the combination of measurement, equipment relationship, predictive signal, and review workflow. A customer should not have to infer which machine a topic belongs to or whether a value is relevant to a current alert. Good asset mapping reduces investigation time and makes an insight easier to trust. It also provides a repeatable structure for adding similar machines or another site after a successful pilot.')

    h(d,'Predictive maintenance explained for buyers')
    h(d,'What machine learning adds',2)
    p(d,'Machine learning looks for patterns across equipment history that are difficult to express with one fixed rule. It can compare a current vibration pattern with behavior seen during healthy operation, recognize a pattern associated with a verified fault, or estimate a remaining useful-life horizon when enough outcome history exists. These are different tasks, and they require different evidence. PredictaLine supports all three at the platform level, while the correct starting point for a customer is determined by the data available and the decision they need to make.')
    h(d,'What makes a prediction trustworthy',2)
    p(d,'A useful prediction needs clean, correctly mapped data; a model tested on unseen periods or assets; a documented active version; and a clear route for user feedback. The platform records data processing and training runs so a result can be traced to its inputs and model version. Monitoring checks whether incoming data and model behavior have changed. These controls support reliability, but they do not remove the need for expert review. A sales discussion should explain that PredictaLine is an operational process, not a single prediction score.')
    h(d,'Why the implementation is phased',2)
    p(d,'The best first use case may be anomaly detection on well-instrumented motors, even if the long-term ambition includes fault categories and useful-life estimates. A customer may have years of telemetry but very few verified fault labels. Starting with the data that is ready gives the team a practical monitoring improvement and a path to collect the outcomes needed for stronger models. As evidence grows, the platform can add more specific prediction tasks and expand to comparable assets.')
    table(d,['Customer question','PredictaLine answer','Important qualification'],[
        ('Can we see what is happening now?','Mapped equipment readings, trends, health views, and alerts.','Live freshness depends on the configured source and device availability.'),
        ('Can we detect trouble earlier?','Anomaly and fault signals from approved models.','Lead time and false alarms must be measured for the asset class.'),
        ('Can we plan maintenance?','Risk context and useful-life estimates where supported.','Estimates are planning aids and require suitable historical outcomes.'),
        ('Can it fit our systems?','Scheduled historical ingestion and optional live telemetry.','Source access, mapping, and data quality determine setup effort.')
    ],[1.7,2.55,2.45])

    h(d,'Agentic AI as a planned product layer')
    h(d,'The role of an assistant',2)
    p(d,'An agentic assistant could help a user investigate an alert rather than merely display a score. It could retrieve the latest signal trends, compare them with the asset’s normal range, review recent alerts and maintenance notes, identify missing evidence, and draft a short explanation of what changed. It could then propose next steps such as checking a bearing, verifying a sensor, or observing the asset for another shift. This is a planned direction, not a claim that the current product autonomously performs maintenance work.')
    h(d,'A safe human workflow',2)
    p(d,'The assistant’s output should name its data sources and times, distinguish observed facts from interpretations, and show uncertainty. A maintenance engineer should be able to challenge the recommendation, request supporting evidence, and approve or reject the proposed plan. A proposed work order should only become an operational action through the customer’s normal permissions and review process. This design helps the team use AI to reduce investigation effort while preserving accountability for industrial decisions.')
    h(d,'What needs to be ready first',2)
    p(d,'Agentic assistance depends on the same foundations as predictive maintenance: accurate asset mapping, reliable current readings, trustworthy model results, and access to relevant maintenance context. It also needs clear permissions for what information the assistant may read and what actions it may propose. The roadmap should begin with read-only evidence gathering and reviewed recommendations, then expand only after users find the output accurate and useful.')
    table(d,['Assistant stage','Potential user value','Control'],[
        ('Summarize','Bring recent signals and alerts into one explanation.','Show sources, timestamps, and missing data.'),
        ('Investigate','Suggest checks that could confirm or reject a suspected issue.','Let experts inspect the evidence and disagree.'),
        ('Plan','Draft an inspection sequence or work request.','Require human approval under client workflow.'),
        ('Learn','Use reviewed outcomes to improve future guidance.','Record feedback and monitor quality over time.')
    ],[1.15,3.0,2.55])

    h(d,'Marketing narrative and customer proof')
    p(d,'A clear external narrative starts with the cost of uncertainty: equipment signals exist, but they are fragmented and difficult to turn into timely maintenance decisions. PredictaLine connects those signals to the physical asset, prepares dependable data, applies appropriate predictive models, and gives people a place to review the evidence. The digital twin views add equipment context; optional live inference adds timeliness; planned agentic assistance aims to make investigations faster and more consistent.')
    h(d,'Suggested proof points for a customer case study',2)
    bullets(d,[
        'Describe the equipment family, site context, and failure or maintenance question without exposing sensitive customer details.',
        'State what data was connected, the length of history, and whether live readings were used.',
        'Report data coverage and the number of assets after the mapping and quality checks.',
        'Show how an alert or prediction was reviewed, what action followed, and what the team learned.',
        'Provide measured alert quality, warning time, and operational outcome only after the pilot establishes them.'
    ])
    p(d,'This proof structure avoids unsupported claims while giving buyers the detail needed to judge relevance. A strong case study can also mention limitations: for example, that a model worked for one equipment family but needed more labeled history before it could be used for another. Such candor makes the deployment path easier to understand.')


def full_product(d,h,p,bullets,table,page):
    h(d,'17  Reference operating architecture')
    p(d,'PredictaLine has a data path, a model path, and a user path. The data path extracts and preserves source telemetry, checks it, and organizes accepted readings by equipment model. The model path prepares features, trains and evaluates candidates, records versions, selects an active version, and watches the model over time. The user path maps those outputs to assets, shows condition and alerts, provides prediction requests, and supports optional live delivery. These paths meet at the asset identifier: if the same machine is named differently in source data, live topics, and the application, the result will be unreliable.')
    h(d,'Scheduled processing',2)
    p(d,'The scheduled workflow controls when extraction, validation, feature preparation, training, and monitoring run. A run has a unique ID and recorded status. Raw batches retain a manifest and ingestion boundary. The curated dataset records accepted and rejected readings. Training records metrics, artifacts, and the version produced. This chain allows a team to trace a prediction back through the active model to the data used to train it. Schedules should reflect source-system load and the freshness needed for each task, not simply run as often as possible.')
    h(d,'Application and live processing',2)
    p(d,'The application interface provides asset and model management, training initiation and progress, and prediction requests. The optional live path receives equipment telemetry, groups readings into windows, computes the same features used for training, scores the active model, and publishes recent results. The live path should be monitored separately from scheduled ingestion: one may be healthy while the other is delayed. The frontend should show data freshness and model status so users know what they are viewing.')
    table(d,['Layer','Primary responsibility','Example output'],[
        ('Source connection','Read approved historical and optional live telemetry.','Timestamped equipment readings.'),
        ('Raw record','Preserve extracted batches and run boundaries.','Files, manifests, status, source range.'),
        ('Curated record','Validate and standardize measurements.','Accepted data grouped by equipment model.'),
        ('Model lifecycle','Train, evaluate, register, and select versions.','Active model and auditable run history.'),
        ('Delivery','Provide results to users and other approved systems.','Prediction, alert, asset and twin context.'),
        ('Monitoring','Check data, performance, and operational use.','Review items and retraining recommendation.')
    ],[1.25,2.8,2.65])

    h(d,'18  Detailed client prerequisites')
    h(d,'Equipment and process information',2)
    p(d,'The client should provide an equipment register for the pilot with stable IDs, site and area membership, machine and component names, criticality, and the person responsible for each asset. The team also needs the maintenance question, known failure modes, and an explanation of how the equipment operates across idle, startup, normal load, and exceptional states. These details affect both data interpretation and alert response. If a 3D view is desired, the client should provide a suitable equipment model and confirm which asset it represents.')
    h(d,'Historical and live data',2)
    p(d,'For historical data, the client should identify the source system, access owner, extraction method, retention period, timestamp standard, sensor identifiers, units, sampling frequency, and known gaps. If fault classification or useful-life prediction is in scope, maintenance events and outcome dates are needed as well. For live data, the client should provide approved topic access, message examples, expected publish frequency, and a contact who can diagnose device or broker issues. Access should follow the client’s security process, with test and production endpoints clearly separated.')
    h(d,'People and governance',2)
    p(d,'A workable deployment needs a sponsor, an equipment expert, a data or source-system owner, a maintenance workflow owner, and a person authorized to accept model results for operational use. The client should define who receives alerts, how quickly they are reviewed, and where inspection outcomes are recorded. Our team can configure and validate the platform, but it cannot infer these responsibilities from sensor data alone.')
    table(d,['Client input','Minimum useful detail','Used for'],[
        ('Asset register','Stable IDs, hierarchy, equipment type, owner.','Mapping, dashboard, twin, alert routing.'),
        ('Sensor inventory','IDs, quantities, units, sampling, source paths.','Validation, features, live scoring.'),
        ('History','Time range, gaps, maintenance and fault events.','Model selection and evaluation.'),
        ('Access approval','Source and live access, test environment, security contact.','Connection and rollout.'),
        ('Operating rules','Reviewers, escalation, work process, success measures.','Actionable predictions and pilot assessment.')
    ],[1.45,3.0,2.25])

    h(d,'18A  Client hardware software and network requirements')
    p(d,'A company can begin with historical sensor data, so buying new sensors is not always a prerequisite. Live monitoring requires an active path from equipment to the platform. The exact hardware size and software deployment pattern depend on asset count, sensor frequency, retention, availability targets, and whether the platform runs in a client environment or an agreed hosted environment. The items below are the readiness requirements to confirm during discovery, not a fixed bill of materials.')
    h(d,'Equipment and edge hardware',2)
    table(d,['Client-side item','Required when','What the client must confirm'],[
        ('Existing sensors or instruments','Needed for any measured condition.','Which signals are installed, their units, calibration state, sample rate, and machine mapping.'),
        ('Equipment controller or collector','Needed if readings originate at a controller or local historian.','How readings are exposed, whether timestamps are applied, and who maintains the device.'),
        ('Industrial gateway or edge computer','Needed when equipment cannot publish directly to the approved network path.','Capacity to collect chosen signals, buffer brief outages, and send data securely.'),
        ('Site network connectivity','Needed for live transfer or scheduled extraction from on-premise systems.','Route, bandwidth, permitted destinations, outage behavior, and network owner.'),
        ('3D equipment files','Optional for the 3D viewer.','A usable model file, asset association, and permission to use it.')
    ],[1.55,2.15,3.0])
    p(d,'If a sensor is absent or unreliable, the client and our team should decide whether to exclude that signal, repair the measurement path, or add instrumentation through the client’s normal engineering process. The platform cannot recover a physical measurement that is not captured. For high-frequency signals, the team should agree whether full waveforms or calculated summaries are required; this choice affects gateway, network, and storage capacity.')
    h(d,'Software and data-system prerequisites',2)
    table(d,['Client-side item','Purpose','Readiness check'],[
        ('Historical telemetry source','Provides time-stamped readings for preparation and training.','Approved read access, schema, retention, and sample export.'),
        ('Live message source','Provides current readings for optional live monitoring and inference.','Topics, message examples, authentication, ownership, and availability.'),
        ('Asset and maintenance records','Provides equipment IDs, work history, failure outcomes, and context.','Data owner, export or interface, and link to pilot assets.'),
        ('Identity and access process','Controls who may use data, models, and configuration.','Named users or groups, role approvals, and review owner.'),
        ('User workstations and browser','Allows users to open the application.','Supported modern browser, site access, and display needs.'),
        ('Client hosting environment','Only if the company will host the platform.','Compute, storage, backup, monitoring, and operations ownership agreed in design.')
    ],[1.55,2.3,2.85])
    p(d,'The company does not need to install a named analytics or ML package on each user workstation. Users access the application through a browser. If the client hosts the platform, its infrastructure team must provide an approved runtime environment and persistent storage; our team then supplies the deployment design and configures the platform services. If hosting is provided elsewhere, the client still provides approved source connectivity, security review, and user access.')
    h(d,'Network and security prerequisites',2)
    bullets(d,[
        'Document the source and destination systems, approved network routes, and whether connections are inbound or outbound.',
        'Approve service identities or credentials for read-only historical extraction and optional live telemetry, with rotation ownership.',
        'Use encrypted transport where the client policy requires it and confirm certificate, firewall, and proxy responsibilities.',
        'Agree on where raw data, curated data, model artifacts, logs, and recent predictions may be stored.',
        'Define retention, backup, recovery, audit access, and incident contacts for the selected hosting arrangement.',
        'Provide a test environment or approved test data before production access is used.'
    ])
    p(d,'Specific machine sizes, storage volumes, firewall rules, and throughput limits should be produced after the pilot inventory. As an input to that sizing, the client should provide the number of assets and sensors, average and peak message rates, payload sizes, historical years to load, expected retention, number of users, required uptime, and recovery objective. Our team can then propose a resource plan for approval rather than guessing a universal minimum.')
    h(d,'Client and provider setup split',2)
    table(d,['Client prepares','Our team prepares'],[
        ('Sensors, controllers, gateways, and source-system access under the client’s ownership.','Data connectors, extraction schedules, validation rules, and asset mapping.'),
        ('Network routes, credentials, security approval, and a test path.','Connection testing, error handling, and live topic configuration where in scope.'),
        ('Hosting capacity and operations support if self-hosted.','Platform deployment design, service configuration, and sizing recommendation.'),
        ('Equipment experts, users, work process, and acceptance criteria.','Model training, quality review, application setup, monitoring, and handover.')
    ],[3.35,3.35])
    p(d,'Readiness is demonstrated with a small end-to-end test: one known asset and sensor are mapped, historical readings reach the curated dataset, a user can see the correct asset in the application, and—if live monitoring is in scope—a current reading arrives with its timestamp and expected unit. This test should pass before the team scales to the full pilot.')

    h(d,'19  Digital twin monitoring setup')
    p(d,'The twin should start with the asset hierarchy and a one-to-one mapping between a physical asset and its application identity. Sensors should attach to the correct machine or component, and each signal should have a defined unit and source. The graph can then show how assets relate, and the 3D viewer can show a supplied equipment model. A live monitoring layer can attach the latest readings, trends, alerts, and prediction status to those same identities once live connections and freshness checks are in place.')
    h(d,'What users need to see',2)
    bullets(d,[
        'Asset name, location, equipment model, and the responsible maintenance group.',
        'Latest value and timestamp for each important sensor, including an explicit stale or missing state.',
        'Recent trend and threshold context, with the time range and units visible.',
        'Active alerts and predictive results, with severity and a route to supporting evidence.',
        'Related components and sensors, so a user can move from an overview to a specific cause.',
        'Maintenance notes and recent actions where the client has approved those records for use.'
    ])
    p(d,'The 3D model is an aid to navigation and understanding. Its visual presence does not guarantee that the underlying telemetry is connected. During acceptance, the team should select several physical assets and demonstrate that the displayed model, graph node, readings, and alert all identify the same equipment. If a model is missing, the relationship graph and asset detail view should still support the workflow.')

    h(d,'20  Agentic assistance design and dependencies')
    p(d,'Agentic AI is planned, so a deployment should separate the current product scope from the future assistant scope. The intended assistant can gather evidence across the asset hierarchy, recent telemetry, model output, alerts, and approved maintenance history. It can summarize what changed, identify information gaps, and draft a proposed inspection plan. It should not treat a prediction as proof of a fault or issue an unreviewed maintenance instruction.')
    h(d,'Inputs and permissions',2)
    p(d,'Before an assistant can be useful, asset IDs and timestamps must match across systems. Maintenance records need enough structure to connect an event to the equipment and date. Permissions must specify which records the assistant may read and which actions it may suggest. If external work-management integration is later added, the assistant should prepare a draft for authorized human approval rather than create an operational commitment by itself.')
    h(d,'Quality and audit',2)
    p(d,'Each assistant response should identify the evidence it used, separate measurements from inference, and state when data is missing or old. A user should be able to correct an asset match, reject a recommendation, and record the reason. Evaluations should measure factual accuracy, usefulness of proposed checks, missing-data handling, and the rate at which experts accept or revise suggestions. The system should retain a review trail so the organization can improve prompts, retrieval, and workflow rules without obscuring who approved an action.')
    table(d,['Stage','Output','Human control'],[
        ('Evidence collection','Relevant readings, alerts, model result, service context.','User can open underlying records.'),
        ('Reasoning support','Short explanation and possible causes.','Expert can correct or reject interpretations.'),
        ('Plan drafting','Proposed checks, priority, missing evidence.','Authorized person approves any work request.'),
        ('Feedback','Reviewed outcome and corrections.','Owner decides if guidance should change.')
    ],[1.35,2.75,2.6])

    h(d,'21  Implementation plan by phase')
    table(d,['Phase','Delivery activities','Exit evidence'],[
        ('Discovery','Scope assets, users, objective, source access, and baseline.','Agreed pilot charter and ownership.'),
        ('Data setup','Connect sources, map assets and sensors, run raw and curated flows.','Reviewed data quality and mapping report.'),
        ('Model setup','Prepare features, train candidates, validate and approve a version.','Recorded run, evaluation, and active version decision.'),
        ('User setup','Configure views, alerts, recipients, optional live results.','User walkthrough with correct asset and evidence links.'),
        ('Pilot','Observe results, collect feedback, measure outcomes.','Pilot review against pre-agreed measures.'),
        ('Operational handover','Set owners, monitoring cadence, response and rollback.','Accepted runbook and support contacts.')
    ],[1.15,3.0,2.55])
    p(d,'The phases should be treated as gates. If the data quality review fails, more model training does not solve the underlying problem. If a model performs well in an offline test but users cannot act on its alerts, the pilot should improve the workflow before expanding. The decision to move to another asset family should include a new mapping and validation check, because similar machines may have different sensors, duty cycles, or maintenance histories.')

    h(d,'22  Daily and periodic operating procedures')
    h(d,'Daily review',2)
    p(d,'The operational user checks data freshness, assets in alert, and predictions that need review. They confirm whether an alert matches current operating conditions, record an action or reason for deferral, and flag suspected data problems. If an important source is stale, the user should not treat an old healthy status as current assurance.')
    h(d,'Weekly or agreed review',2)
    p(d,'The reliability and platform teams review alert usefulness, unresolved cases, missing sensors, pipeline failures, and changes in asset configuration. They compare prediction patterns with inspection outcomes and check whether threshold or routing changes are needed. The review should capture both confirmed issues and false alarms; otherwise the system cannot improve its practical value.')
    h(d,'Periodic model review',2)
    p(d,'The model owner examines drift, performance against known outcomes, and whether equipment behavior or process conditions have changed. If retraining is needed, a new run is evaluated as a challenger. It should become active only after the agreed quality and approval checks. The previous approved version should remain available for rollback if the new one causes problems.')
    p(d,'These operating routines turn the platform into a maintained service rather than a one-time installation. The frequency may vary by asset criticality, data volume, and the customer’s existing maintenance rhythm, but the owners and evidence should be explicit from the start.')
