def expand_marketing(d,h,p,bullets,table,page):
    h(d,'Who benefits and what each group needs to know')
    p(d,'PredictaLine serves several roles in the same maintenance process. A plant manager needs a concise view of equipment risk and the work that may affect production. A reliability engineer needs trends, model evidence, and the ability to compare similar assets. A maintenance planner needs enough warning to arrange inspection, people, parts, and a suitable work window. A technician needs the exact asset and signals behind a recommendation. The platform is most useful when these views share the same asset definitions and when each alert has an agreed owner.')
    table(d,['Audience','Primary question','Useful information'],[
        ('Plant leadership','Which equipment may threaten output?','Fleet condition, important alerts, changes over time, pilot measures.'),
        ('Reliability team','What is changing and why?','Signal history, operating context, model result, related assets.'),
        ('Maintenance planning','When should we inspect or repair?','Risk priority, estimated horizon, work history, action owner.'),
        ('Technicians','What should we check?','Machine and component identification, relevant measurements, inspection context.')
    ],[1.4,2.25,3.05])
    p(d,'The platform provides information for these decisions; it does not make a maintenance decision on the customer’s behalf. The operating value depends on whether a signal reaches the right person with enough time and context to act.')

    h(d,'The difference between condition monitoring and prediction')
    p(d,'Condition monitoring shows what equipment is doing now and how readings are changing. Fixed rules can highlight when a measurement crosses a limit. Predictive maintenance adds learned patterns from historical data to estimate whether the behavior is unusual, what type of fault may be developing, or how much useful life may remain. Both approaches can be used together. A model should not obscure a clear threshold, and a threshold alone may miss a pattern across several sensors.')
    p(d,'For a customer, this distinction matters because the data requirement and the business claim are different. A fleet dashboard can be useful soon after signals are mapped. A reliable fault classifier requires credible fault examples. A useful life estimate requires longer histories and outcome data. PredictaLine can support these stages, but the pilot should start with the question the available data can answer responsibly.')
    h(d,'A realistic customer journey',2)
    bullets(d,[
        'Begin with visibility: connect a focused asset group, confirm that readings and asset identities are correct, and make the current condition easy to review.',
        'Add reliable alerts: agree on thresholds, severity, ownership, and how users record whether an alert was useful.',
        'Introduce models: train and validate the prediction type supported by the data, compare it with the existing process, and review examples with experts.',
        'Operationalize: route approved results to users, measure response and outcomes, and monitor whether data or model behavior changes.',
        'Expand carefully: reuse successful mappings and model definitions for comparable equipment while validating each new site or operating context.'
    ])

    h(d,'Integration and deployment message')
    p(d,'The clearest integration message is that PredictaLine connects to the data and equipment structure the customer already has. Historical readings may be extracted on a schedule from an approved database. Live telemetry can be added when devices or an existing broker publish measurements. Data is then mapped to assets, checked for quality, and organized for analytics and training. The application exposes asset views, training progress, models, and prediction results; a live stream can also carry recent predictions to other systems.')
    p(d,'“Easy integration” should be explained as a guided, incremental setup rather than a promise of zero effort. The client must provide access, data definitions, equipment context, and reviewers. Our team provides configuration and validation. The time required varies with source-system access, data quality, sensor coverage, and the number of equipment types. A narrow pilot reduces uncertainty and creates a repeatable pattern for expansion.')
    table(d,['Integration area','What must be agreed'],[
        ('Historical data','Source, time range, timestamps, equipment IDs, units, access method, refresh schedule.'),
        ('Live telemetry','Topic structure, message format, expected rate, access, disconnect handling.'),
        ('Equipment context','Site hierarchy, asset and component names, sensor ownership, model definitions.'),
        ('User workflow','Alert recipients, review responsibilities, maintenance action and feedback process.'),
        ('Success measures','Baseline, lead time, alert quality, downtime or planning measures appropriate to the pilot.')
    ],[1.45,5.25])

    h(d,'What the digital twin contributes')
    p(d,'A digital twin is valuable when it connects an equipment representation to trustworthy operational data. The current PredictaLine frontend provides two useful starting points: a graph of asset relationships and a 3D model viewer. The graph shows how a machine relates to its site, components, and sensors. The viewer offers spatial equipment context when a model has been supplied. Together, they can help a user navigate from an alert to the machine and measurements that need attention.')
    p(d,'The longer-term opportunity is to place live condition directly in this equipment context. A user could inspect a machine and see relevant trends, alerts, and health changes beside it. An agentic assistant could gather recent signals and service history, explain a suspected issue, and prepare a proposed inspection plan for review. These are product directions and should not be described as currently deployed capabilities.')
    p(d,'A practical roadmap should progress from reliable live mapping to validated predictive results and then to assisted workflows. Each step needs its own evidence. A visually convincing twin without accurate sensor mapping and dependable condition data would not be enough for a maintenance decision.')

    h(d,'Claims marketing can make with confidence')
    table(d,['Appropriate statement','Evidence or qualification'],[
        ('PredictaLine brings telemetry and asset context together.','Supported by the frontend hierarchy and the supplied backend design.'),
        ('The platform supports three predictive task types.','Based on the supplied backend capability overview; results depend on data and model quality.'),
        ('Training and model versions are tracked.','Based on the supplied backend process and run history.'),
        ('Live scoring is available as an optional setup.','Requires live telemetry and deployment-specific configuration.'),
        ('Agentic assistance is planned.','Discuss as a roadmap direction, with scope and dates to be confirmed.')
    ],[2.45,4.25])
    p(d,'Avoid publishing a numeric claim about avoided downtime, accuracy, return on investment, or useful-life precision before a customer pilot establishes it. A stronger customer story is concrete: which asset was monitored, which signal changed, how early the team was informed, what action followed, and what outcome was recorded.')

    h(d,'Suggested pilot success measures')
    p(d,'The pilot should compare PredictaLine with the customer’s current process. Useful measures include the proportion of expected readings received, the share of alerts judged actionable, warning time before a confirmed issue, false alarms per asset per month, time to investigate an alert, and whether work could be scheduled rather than performed urgently. If reliable downtime or repair-cost data exists, the team can also review those outcomes. Measures should be defined before the pilot so positive and negative findings are equally visible.')
    p(d,'A successful pilot is not only a model score. The system must deliver readings reliably, map alerts to the correct equipment, remain understandable to users, and fit a real maintenance response. If any of those conditions fails, the next step is to improve data or workflow before expanding the deployment.')


def expand_product(d,h,p,bullets,table,page):
    h(d,'11  Configuration reference for a deployment')
    p(d,'The implementation team should record the following configuration as a shared deployment baseline. Keeping it together reduces confusion when assets, data sources, and model versions change. Values should be reviewed with the client’s operations and security owners before go-live.')
    table(d,['Configuration','Required decisions','Owner'],[
        ('Workspace','Sites in scope, users, roles, and operating scenario.','Joint'),
        ('Asset model','Equipment family, measurements, units, properties, and version.','Our team with client expert'),
        ('Hierarchy','Enterprise, site, area, work center, asset, component, and sensor IDs.','Client provides; our team maps'),
        ('Historical source','Connection, extraction scope, frequency, and ingestion boundary.','Joint'),
        ('Live source','Topic paths, message fields, time windows, and disconnect policy.','Joint if live is used'),
        ('Alerts','Severity, thresholds, recipients, review and closure process.','Client operations'),
        ('Models','Prediction task, training trigger, acceptance gate, active version.','Joint'),
        ('Monitoring','Data quality, drift, performance review, and retraining policy.','Joint')
    ],[1.2,4.15,1.35])
    p(d,'In the frontend, asset models define measurements and properties. Assets are then associated with a model, and sensors can be mapped to measurement keys and live topics. A model version should be treated as a configuration change: the team should record what changed, which assets use it, and whether earlier data remains compatible.')

    h(d,'12  Data contracts and the first validation run')
    p(d,'Before scheduling a full extraction, run a small sample through the data flow. The sample should cover normal operation, a known stop or maintenance event if available, and a period with missing or irregular data. The team should compare source counts with the raw batch manifest, then compare raw and accepted counts after validation. Rejected rows should be categorized and reviewed rather than silently discarded.')
    h(d,'Minimum reading fields',2)
    table(d,['Field','Purpose','Validation question'],[
        ('Equipment identifier','Links a measurement to an asset.','Does it match the agreed hierarchy?'),
        ('Sensor or measurement key','Identifies what was measured.','Is it mapped to the correct model field?'),
        ('Timestamp','Places the reading in sequence.','Is the time zone and clock behavior known?'),
        ('Value and unit','Carries the physical measurement.','Is the value plausible and unit supported?'),
        ('Source reference','Allows tracing to the originating system.','Can a disputed value be checked?')
    ],[1.65,2.55,2.5])
    p(d,'The exact source schema may differ. The contract should document field names, types, allowed units, expected sampling, late-arrival policy, duplicate definition, and how an equipment or sensor rename is represented. For a live stream, it should also define message ordering, missing fields, and whether every reading carries its own timestamp.')
    p(d,'A completed validation run produces a short evidence pack: source and accepted row counts, the rejected-row summary, unit conversions applied, missing-signal periods, and examples of correctly mapped assets. The client’s equipment expert should sign off on the meaning of the data before it is used for training.')

    h(d,'13  Training design and acceptance criteria')
    p(d,'Training begins with a clear target and a dataset boundary. The team records which assets and dates are included, the outcome being predicted, and which periods are held back for evaluation. A time-based split is often important because the model will ultimately predict future behavior from past observations. The team should check whether multiple readings from the same incident appear in both training and evaluation, which could make results look stronger than they are.')
    h(d,'How the three model types differ in practice',2)
    p(d,'An anomaly model can be a sensible first step when fault labels are sparse. It learns the range of representative operation and flags departures. Its output requires review because a new operating mode can also appear unusual. A fault classifier requires enough verified examples of each fault category. It should report uncertainty and avoid forcing every unfamiliar pattern into a known class. Remaining useful life modeling requires dated failure, replacement, or condition-end events; otherwise the target is too uncertain to support a useful estimate.')
    p(d,'Evaluation should include more than one aggregate metric. Review false alarms, missed events, lead time, performance across machines and operating states, and stability when signals are missing. For useful-life estimates, review the size and direction of error at several horizons. The acceptance gate should also include a user review of individual cases: can an engineer understand why the result appeared and identify a sensible next step?')
    table(d,['Gate','Example question'],[
        ('Data readiness','Are the training records complete enough and correctly linked to equipment and events?'),
        ('Technical performance','Does the model meet agreed error, recall, and false alarm limits on held-back data?'),
        ('Operational usefulness','Does it give enough notice and evidence for an actual maintenance decision?'),
        ('Deployment readiness','Can the same features be calculated from the data available during live use?'),
        ('Approval','Who accepts the active version, and how can the previous version be restored?')
    ],[1.55,5.15])

    h(d,'14  From model output to a maintenance action')
    p(d,'A production prediction should have a traceable record: equipment and sensor identifiers, prediction type, score or estimate, time horizon, model version, input time window, generation time, and a link to the source readings. The interface should make it clear whether a result is current, delayed, or based on incomplete data. This is particularly important when a live device stops publishing.')
    p(d,'The response path should be agreed in advance. A low-severity signal may be watched for persistence. A stronger or repeated signal may go to a reliability engineer for review. A confirmed issue can become an inspection request or maintenance work item under the client’s normal approval process. The review outcome should be recorded, including false alarm, confirmed fault, deferred action, or data problem, so the team can improve both model and workflow.')
    h(d,'Illustrative motor case',2)
    p(d,'A motor’s vibration rises over several windows while temperature also trends upward. The live process groups readings, prepares the same features used in training, and scores them with the active model. The application shows an anomaly with the affected motor, related sensor values, and recent trend. A reliability engineer checks load and operating state, then reviews the motor and bearing history. If the signal is credible, the planner arranges an inspection at the next suitable stop. The inspection result is recorded and later used in performance review. This example explains the process; it is not a claim about a specific deployed customer result.')

    h(d,'15  Operating controls and support ownership')
    p(d,'The platform needs named owners after launch. Data ingestion failures, model performance, asset mapping, and alert response are different responsibilities. A simple support model makes it clear who notices an issue, how it is escalated, and when users should stop relying on a result. The client should define operational on-call or review coverage; our team should define platform and model support coverage for the agreed service arrangement.')
    table(d,['Condition','Immediate response','Longer-term correction'],[
        ('Source data stops','Mark data stale and notify the data owner.','Restore source connection and examine missing interval.'),
        ('Sensor or unit changes','Pause affected interpretation if values are unreliable.','Update mapping, conversion, and model review.'),
        ('Pipeline run fails','Keep prior approved output; surface run status.','Retry from tracked boundary and diagnose cause.'),
        ('Model quality declines','Review alerts and consider the prior approved version.','Investigate drift, retrain, validate, and approve.'),
        ('Incorrect asset link','Stop routing affected alerts to maintenance.','Correct hierarchy and replay or review affected records.')
    ],[1.5,2.45,2.75])
    p(d,'Access to raw readings, curated datasets, model artifacts, and administrative controls should follow client-approved roles. The implementation plan should document retention, backup and recovery needs, audit history, and the route for changing credentials or endpoints. These are deployment decisions, not assumptions that can be taken from a frontend demonstration.')

    h(d,'16  Detailed acceptance and handover checklist')
    bullets(d,[
        'A sample of assets and sensors has been checked against the client equipment register and physical naming.',
        'Historical extraction can be rerun from a recorded boundary, and each batch has a manifest and status.',
        'Curated data checks are documented, rejected records can be reviewed, and unit handling is confirmed.',
        'Training runs link data, features, evaluation, model versions, and promotion decisions by run ID.',
        'The active model meets the agreed technical and operational quality gate on held-back data.',
        'Application predictions identify the asset, time, model version, and relevant evidence.',
        'If live inference is in scope, the team has tested delayed readings, missing sensors, and stream recovery.',
        'Alert owners, escalation rules, human review, and outcome recording have been exercised with users.',
        'Monitoring has named owners, review frequency, thresholds, and a retraining or rollback procedure.',
        'The client has received configuration records, known limitations, and the support handover.'
    ])
    p(d,'The handover should include a working demonstration using client-approved data, a record of unresolved limitations, and an agreed date for the first performance review. A deployment is ready when both the technical flow and the human response flow are demonstrated end to end.')
