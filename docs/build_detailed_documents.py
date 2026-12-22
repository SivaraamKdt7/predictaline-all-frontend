from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

OUT = Path(__file__).resolve().parent
INK = RGBColor(24, 37, 48)
MUTED = RGBColor(89, 101, 111)

def document(title, subtitle):
    d=Document(); sec=d.sections[0]
    sec.page_width=Inches(8.5); sec.page_height=Inches(11)
    sec.top_margin=Inches(.73); sec.bottom_margin=Inches(.7)
    sec.left_margin=Inches(.82); sec.right_margin=Inches(.82)
    for key in ('Normal','Title','Subtitle','Heading 1','Heading 2','Heading 3'):
        d.styles[key].font.name='Aptos'
    normal=d.styles['Normal']; normal.font.size=Pt(10.5); normal.font.color.rgb=INK
    normal.paragraph_format.line_spacing=1.17; normal.paragraph_format.space_after=Pt(8)
    title_style=d.styles['Title']; title_style.font.size=Pt(24); title_style.font.bold=True; title_style.font.color.rgb=RGBColor(0,0,0)
    title_style.paragraph_format.space_after=Pt(6)
    sub=d.styles['Subtitle']; sub.font.size=Pt(11); sub.font.italic=False; sub.font.color.rgb=MUTED
    sub.paragraph_format.space_after=Pt(14)
    for key,size in [('Heading 1',16),('Heading 2',12),('Heading 3',10.5)]:
        st=d.styles[key]; st.font.size=Pt(size); st.font.bold=True; st.font.color.rgb=RGBColor(0,0,0)
        st.paragraph_format.space_before=Pt(13 if key=='Heading 1' else 9)
        st.paragraph_format.space_after=Pt(5); st.paragraph_format.keep_with_next=True
    d.add_paragraph(title,'Title'); d.add_paragraph(subtitle,'Subtitle')
    foot=sec.footer.paragraphs[0]; foot.alignment=WD_ALIGN_PARAGRAPH.RIGHT
    run=foot.add_run('PredictaLine  |  December 2026'); run.font.size=Pt(8); run.font.color.rgb=MUTED
    return d

def para(d,text): d.add_paragraph(text)
def h(d,text,level=1): d.add_heading(text,level)
def bullets(d,items):
    for item in items: d.add_paragraph(item,'List Bullet')
def numbered(d,items):
    for item in items: d.add_paragraph(item,'List Number')
def page(d): d.add_page_break()

def table(d,headers,rows,widths=None):
    tb=d.add_table(rows=1,cols=len(headers)); tb.style='Table Grid'
    for i,value in enumerate(headers):
        cell=tb.rows[0].cells[i]; cell.text=value
        shd=OxmlElement('w:shd'); shd.set(qn('w:fill'),'1C3447'); cell._tc.get_or_add_tcPr().append(shd)
        for run in cell.paragraphs[0].runs: run.font.bold=True; run.font.color.rgb=RGBColor(255,255,255); run.font.size=Pt(9)
    for j,row in enumerate(rows):
        cells=tb.add_row().cells
        for i,value in enumerate(row):
            cells[i].text=value; cells[i].vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
            if j%2:
                shd=OxmlElement('w:shd'); shd.set(qn('w:fill'),'F0F4F6'); cells[i]._tc.get_or_add_tcPr().append(shd)
            for p in cells[i].paragraphs:
                p.paragraph_format.space_after=Pt(3); p.paragraph_format.space_before=Pt(2)
                for run in p.runs: run.font.size=Pt(9)
    for idx,row in enumerate(tb.rows):
        trPr=row._tr.get_or_add_trPr()
        trPr.append(OxmlElement('w:cantSplit'))
        if idx==0: trPr.append(OxmlElement('w:tblHeader'))
    if widths:
        for row in tb.rows:
            for i,w in enumerate(widths): row.cells[i].width=Inches(w)
    d.add_paragraph().paragraph_format.space_after=Pt(0)

m=document('PredictaLine Product Overview','What the platform does, why it matters, and how it fits into industrial operations')
para(m,'PredictaLine is an industrial telemetry and predictive maintenance platform. It brings equipment readings, asset context, maintenance signals, and model results into a workspace that operations and reliability teams can use every day. Its purpose is to help people see developing problems earlier, investigate them with evidence, and decide when maintenance should be planned.')
para(m,'This overview is for leadership, sales, and marketing discussions. It describes the supplied backend capabilities and the current frontend experience. Where the interface uses sample data or a planned capability is discussed, that status is stated explicitly.')
h(m,'The customer problem')
para(m,'Industrial equipment produces a continuous stream of measurements, but the information needed for a maintenance decision is often spread across monitoring screens, equipment records, spreadsheets, and expert knowledge. A high vibration reading alone does not say which machine is affected, whether the reading is unusual for that operating state, or what action should follow. Teams also need confidence that data is complete and that predictive results can be explained and reviewed.')
para(m,'PredictaLine is designed to close that gap. It connects readings to equipment, prepares consistent data for analysis, runs predictive models, and presents the results in the context of the asset and its related sensors. The outcome sought is a more informed maintenance workflow, with measurable value established through a pilot rather than assumed from a demonstration screen.')
h(m,'What PredictaLine brings together')
table(m,['Capability','What it means to a customer'],[
    ('Equipment context','A shared structure for sites, areas, machines, components, and sensors.'),
    ('Condition visibility','A view of current readings, trends, health signals, and alerts across a fleet.'),
    ('Predictive insight','Anomaly detection, fault classification, and remaining useful life estimates where appropriate models and data are available.'),
    ('Model governance','Recorded training runs, quality checks, version history, and an active model selected for use.'),
    ('Digital twin views','A relationship graph and a 3D equipment model viewer in the current frontend.'),
    ('Operational delivery','Predictions through application interfaces and an optional live telemetry stream.')
],[1.5,5.2])
page(m)
h(m,'The main use cases')
h(m,'Monitor equipment condition',2)
para(m,'A dashboard can bring together fleet health, assets needing attention, alert counts, and condition trends. Users can move from a broad view to the affected machine, component, and sensor. This helps an operations team prioritize review and gives maintenance specialists a starting point for diagnosis. Current frontend dashboards include sample figures; a deployment needs its own mapped telemetry and agreed thresholds.')
h(m,'Detect unusual behavior',2)
para(m,'An anomaly model looks for readings or patterns that differ from the learned normal behavior of equipment. It can draw attention to a developing issue even when a single fixed threshold has not been crossed. The signal should be interpreted alongside operating conditions, recent maintenance, and other measurements before action is taken.')
h(m,'Identify likely fault types',2)
para(m,'When historical examples are sufficiently labeled, a classification model can estimate which known fault category best matches the current pattern. This can guide the next inspection, such as checking bearings or alignment, but does not replace a technician’s diagnosis. The usefulness of this use case depends on the coverage and quality of failure history.')
h(m,'Estimate remaining useful life',2)
para(m,'A remaining useful life model estimates how long an asset or component may continue to operate under the conditions represented by its data. The estimate is a planning aid, not a guarantee of a failure date. It is most valuable when equipment history, operating context, and maintenance outcomes are available and the estimate is periodically checked against reality.')
h(m,'Support a faster investigation',2)
para(m,'The asset hierarchy and twin graph show how machines, components, and sensors relate. A user can review a condition signal, inspect connected readings, and follow the relationship to the relevant equipment. The current frontend also includes a 3D model viewer for equipment context when a model is available.')
page(m)
h(m,'Benefits to discuss with customers')
para(m,'PredictaLine aims to improve how a team finds and acts on maintenance risk. The expected benefits should be framed as opportunities to measure during a pilot, because the size of any improvement depends on the equipment, data, process, and response capability at the site.')
table(m,['Outcome to measure','Why it could improve'],[
    ('Earlier awareness','Trends and predictive signals may surface an issue before a breakdown or routine inspection.'),
    ('Better prioritization','The team can rank assets by condition and review the evidence behind an alert.'),
    ('More planned work','Useful warning time can allow inspections and parts preparation to be scheduled.'),
    ('Less fragmented analysis','Readings, asset relationships, alerts, and model results can be reviewed in one workflow.'),
    ('Repeatable decisions','Tracked data and model versions make it easier to understand how a result was produced.')
],[1.6,5.1])
h(m,'A simple example',2)
para(m,'Consider a motor on a production line. Its vibration and temperature sensors produce readings over time. PredictaLine connects those readings to the motor, cleans and organizes the history, and uses an approved model to check whether the pattern is unusual. A rising risk signal appears with the asset and related measurements. The maintenance team reviews the trend, checks operating conditions, and decides whether to inspect the motor during a planned stop. Later, the outcome of that inspection can help improve the model and the process.')
h(m,'How integration works in practical terms')
para(m,'A customer does not need to replace every existing monitoring tool to begin. A pilot can use historical readings already held in an approved source system. If the customer has live telemetry, an optional streaming connection can deliver current readings and return recent predictions. The setup maps each data source and sensor to the customer’s equipment hierarchy, units, and measurement names.')
para(m,'The work is collaborative. The customer provides equipment knowledge, approved data access, and maintenance context. Our team configures the connections, validates data quality, prepares models, and works with users to agree on alert interpretation and success measures. A limited pilot is the most reliable way to establish the effort and value of integration for a specific site.')
page(m)
h(m,'How the platform turns readings into insights')
numbered(m,[
    'Collect and track readings. Scheduled ingestion records each raw batch and where extraction stopped, so runs can be traced and retried.',
    'Check and organize the data. Readings are validated, duplicates and missing fields are handled, supported units are standardized, and accepted data is organized by equipment model.',
    'Train and compare models. Training prepares features, tests candidate models, records results, and applies quality checks before a version is selected for active use.',
    'Deliver predictions. Users can request results through the application; an optional live setup can score incoming readings in short time windows and publish the result.',
    'Watch performance. Ongoing checks identify changes in incoming data or model behavior and can recommend retraining.'
])
para(m,'The platform supports three kinds of predictive output: unusual behavior, likely fault category, and remaining useful life. Which output is suitable for a customer depends on the available data and the maintenance question being addressed. A model should only be promoted for operational use after agreed validation.')
h(m,'Digital twin and product direction')
para(m,'The current frontend has an asset relationship graph and a 3D model viewer. The product direction is to connect live equipment condition more deeply to these views, so a user can see a machine and its changing signals together. Sensor trends, alerts, predictions, and maintenance context can then be organized around the same asset identity.')
para(m,'Agentic AI is a further planned direction. An assistant could gather the relevant signals, explain why an asset needs attention, and draft a proposed inspection or work plan. Human review would remain part of the decision before maintenance work is created or executed. Agentic assistance should be presented as a future capability, not a released feature.')
h(m,'A credible first customer conversation')
para(m,'Start with one equipment family, a small set of critical assets, and a clear maintenance question. Ask what readings are available, how far back the history goes, whether failure and maintenance events are recorded, and who will use the result. Agree on measures such as alert usefulness, lead time, false alarm rate, data completeness, and time saved in investigation. This makes the pilot a test of operational value rather than a demonstration of screens alone.')
from expand_predictaline_content import expand_marketing
expand_marketing(m, h, para, bullets, table, page)
from extend_full_documents import full_marketing
full_marketing(m, h, para, bullets, table, page)
m.save(OUT/'PredictaLine_Marketing_Overview.docx')

t=document('PredictaLine Product and Implementation Guide','A readable end to end guide to client setup, data flow, models, predictions, and operations')
para(t,'This guide describes how a company can implement PredictaLine, from the first data review through daily use and model monitoring. It is written for leaders and delivery teams who need to understand responsibilities, sequence, and decisions without depending on a particular software package. The backend capabilities are based on the supplied product overview; the frontend was inspected separately and currently includes sample or demonstration views.')
h(t,'1  Define the pilot before connecting systems')
para(t,'The first step is to agree on a business question. Examples include finding unusual motor behavior early, distinguishing known bearing faults, or estimating useful life for a high-cost component. The pilot should name the equipment family, site, users, decision owner, expected action after an alert, and success measures. This scope determines which data is needed and which prediction type is realistic.')
table(t,['Decision','Practical question'],[
    ('Asset scope','Which machines and components are in the first deployment?'),
    ('Maintenance objective','What decision should a prediction help the team make?'),
    ('Available history','How much sensor and maintenance history exists, and how complete is it?'),
    ('Response process','Who reviews a signal and who approves an inspection or work order?'),
    ('Success criteria','What improvement will be measured, and against which baseline?')
],[1.5,5.2])
para(t,'A useful pilot may begin with a few representative machines rather than a whole plant. This makes it easier to validate sensor mapping, learn the operating context, and judge false alarms before expansion.')
h(t,'2  Confirm what each side supplies')
table(t,['Client responsibility','Our team responsibility'],[
    ('Identify pilot assets, locations, components, and owners.','Create the equipment hierarchy and reusable asset definitions.'),
    ('Provide approved access to historical readings and, if used, live telemetry.','Configure ingestion, optional live topics, and connection checks.'),
    ('Explain sensor IDs, units, sample rates, and operating states.','Map signals to assets and validate values, units, and time alignment.'),
    ('Share failure labels, inspection results, work orders, and known maintenance events.','Select a suitable modeling approach and prepare training data.'),
    ('Provide experts to review outputs and agree thresholds.','Run model evaluation, configure result delivery, and support pilot review.')
],[3.35,3.35])
page(t)
h(t,'3  Prepare the equipment and sensor model')
para(t,'PredictaLine needs a consistent representation of the plant. An equipment hierarchy links enterprise, site, area, work center, asset, component, and sensor. Each sensor is associated with an equipment item and a measurement such as vibration, temperature, or current. This link allows a reading, alert, prediction, and twin view to refer to the same physical equipment.')
para(t,'For each pilot asset, capture a stable identifier, display name, type or model, parent location, and the components that matter for maintenance. For each signal, capture the sensor identifier, measured quantity, unit, data type, collection frequency, source path or live topic, and any known limits. Optional context such as manufacturer, installation date, duty cycle, and maintenance notes can improve interpretation.')
h(t,'Configuration checks',2)
bullets(t,[
    'Ensure each sensor and source topic maps to the intended asset, with no ambiguous duplicates.',
    'Confirm timestamps use a common time basis and that late or missing readings are understood.',
    'Check that units can be interpreted consistently across machines of the same model.',
    'Record changes to sensor replacement, calibration, or equipment configuration so trends remain interpretable.',
    'Define who can edit mappings and how changes are reviewed before they affect predictions.'
])
h(t,'4  Connect historical and optional live data')
para(t,'Historical ingestion extracts telemetry from an approved source database on a configurable schedule. Each extracted batch is stored in a raw layer as files with a manifest, run ID, and recorded ingestion boundary. The boundary identifies what was already extracted so the next run can continue correctly. If a run fails, its history can be inspected and the work retried without losing traceability.')
para(t,'An optional live connection receives equipment readings through publish-and-subscribe topics. The implementation must agree on topic naming, message shape, timestamp handling, units, authentication, expected frequency, and behavior when a device disconnects. Live data is valuable for current condition and streaming predictions, but it does not remove the need for reliable historical data when a model must be trained.')
page(t)
h(t,'5  Turn raw readings into reliable datasets')
para(t,'The preparation flow has two clear purposes. The raw layer preserves what was extracted and the information needed to trace it. The curated layer accepts readings only after validation and standardization. This separation lets a team investigate source problems without silently changing the evidence used for training.')
h(t,'Raw data handling',2)
para(t,'A scheduled batch records the source range, extraction time, file locations, row counts, and run status. The manifest and ingestion boundary support audit, retry, and recovery. Retention and access rules should match the client’s operational and security needs.')
h(t,'Curated data handling',2)
para(t,'Preparation checks required fields, identifies duplicate readings, validates timestamps and values, converts supported units, and records rejected or questionable rows for review. Accepted readings are organized by equipment model in tables suitable for analysis. Raw and curated processing schedules can be set separately, which allows the client to balance freshness against processing cost and source-system load.')
h(t,'Data quality questions to resolve',2)
table(t,['Question','Why it matters'],[
    ('Are timestamps trustworthy?','Incorrect ordering can distort trends, feature windows, and event labels.'),
    ('Are readings missing or repeated?','Gaps and duplicates can create false patterns or bias training.'),
    ('Did units or sensors change?','A scale change can look like equipment deterioration.'),
    ('Is the operating state known?','Normal behavior may differ between idle, startup, and full load.'),
    ('Are maintenance events linked?','A repair or replacement can reset the condition history.')
],[2.15,4.55])
para(t,'The output of this stage should be a reviewed dataset with a documented time range, equipment coverage, data quality summary, and known limitations. That review is a gate before model training.')
page(t)
h(t,'6  Build, evaluate, and manage models')
para(t,'Training can be started from the application or run on an agreed schedule. A training run takes a defined data snapshot, prepares features, trains candidate models, tunes their settings, evaluates them, and records metrics and artifacts. A unique run ID links the source data, preparation, experiment, model version, and later deployment history.')
h(t,'Choose the right prediction task',2)
table(t,['Prediction type','Suitable question','Data requirement'],[
    ('Anomaly detection','Does this pattern differ from expected operation?','Representative normal operation and trustworthy signals.'),
    ('Fault classification','Which known fault type best fits this pattern?','Reliable examples labeled by fault category.'),
    ('Remaining useful life','How much usable life may remain?','Longitudinal condition history and credible failure or replacement outcomes.')
],[1.35,2.45,2.9])
para(t,'Feature preparation turns raw sensor sequences into model inputs, often by summarizing measurements over time windows. The same definitions must be used during training and live scoring, otherwise a production reading may be interpreted differently from training data. Features and training data should be reviewed for missing values, leakage from future information, and differences between machines or operating states.')
h(t,'Quality review and version selection',2)
para(t,'Candidate models are compared against agreed criteria, including performance on data not used for fitting, false alarm behavior, stability across assets, and usefulness to maintenance users. A version that passes the checks may be selected as the active champion. Other versions remain available as challengers for comparison. Promotion should be recorded with the approving person, date, metrics, and intended asset scope.')
para(t,'A model registry and experiment history make results reproducible. They do not by themselves prove that a model is operationally useful. Domain experts should review examples of correct and incorrect predictions and confirm that the alerts lead to a reasonable action.')
page(t)
h(t,'7  Deliver predictions to users and systems')
para(t,'The application interface can start training, show pipeline progress, display model versions, manage assets, and request predictions from sensor readings. For a user, the result should answer three questions: which asset needs attention, what evidence supports the signal, and what review or action is appropriate. Scores and useful-life estimates should be shown with their time horizon and limitations.')
h(t,'Optional live streaming inference',2)
para(t,'Where live telemetry is available, a streaming workflow groups incoming readings into time windows, applies the same feature preparation used during training, and scores them with the active model. It can publish anomaly, fault, or useful-life results back to the live message stream. Recent predictions can also be retrieved by the frontend. This path needs controls for incomplete windows, delayed messages, sensor silence, and model-version changes.')
h(t,'Alerts and human response',2)
para(t,'A prediction is most useful when it connects to a clear response. The client and our team should define alert thresholds, severity, suppression of repeated signals, and the route to the responsible maintenance person. The alert should link to the asset, relevant readings, model version, and the time of the prediction. The client owns the decision to inspect, defer, or create maintenance work.')
h(t,'8  Use the digital twin as context')
para(t,'The current frontend includes a relationship graph and a 3D model viewer. The graph helps users move among sites, assets, components, and sensors. The 3D viewer allows an equipment model to be loaded and inspected. These views can help users orient themselves while interpreting a condition signal, subject to the client having accurate asset mapping and a suitable 3D model.')
para(t,'A deeper live digital twin and agentic assistance are planned product directions. The live twin would connect current telemetry, condition trends, alerts, and predictions more directly to the equipment representation. An agentic assistant could collect evidence and propose an inspection plan, but a person should review any proposed action before it becomes work. These capabilities should be scoped separately from the current pilot unless they are explicitly included and validated.')
page(t)
h(t,'9  Monitor data and model health')
para(t,'A separate scheduled workflow checks whether incoming readings have changed and whether model performance remains acceptable. It may detect missing sensors, changed units, altered operating patterns, or a decline in prediction quality. It can recommend retraining. Automatic retraining is an optional configuration; whether a retrained version becomes active should still follow the agreed quality and approval rules.')
table(t,['Monitor','Review question','Possible response'],[
    ('Data quality','Are required signals arriving in the expected form?','Repair mapping, source access, or sensor process.'),
    ('Data drift','Has the input pattern changed from the training period?','Investigate operating changes and assess retraining.'),
    ('Model performance','Are alerts and estimates still useful against actual outcomes?','Recalibrate, retrain, or roll back a model version.'),
    ('Operational use','Are users reviewing signals and recording outcomes?','Adjust alert routing, thresholds, or workflow.')
],[1.25,2.65,2.8])
h(t,'10  Roll out in controlled stages')
numbered(t,[
    'Discovery: confirm the pilot assets, maintenance decisions, data access, and success measures.',
    'Data readiness: validate identifiers, timestamps, units, coverage, operating context, and event labels.',
    'Configuration: create hierarchy and sensor mappings, schedules, roles, and optional live connections.',
    'Model development: train and review candidate models with maintenance experts.',
    'Shadow review: compare predictions with actual operations before relying on them for decisions.',
    'Operational pilot: route reviewed alerts to users, document actions, and measure outcomes.',
    'Expansion: add equipment only after mapping, data quality, model performance, and support ownership are confirmed.'
])
para(t,'The pilot exit review should record data reliability, alert usefulness, false alarm rate, lead time, user feedback, and any observed maintenance benefit. Expansion should include a named owner for integrations, data quality, model review, and user support.')
from expand_predictaline_content import expand_product
expand_product(t, h, para, bullets, table, page)
from extend_full_documents import full_product
full_product(t, h, para, bullets, table, page)
t.save(OUT/'PredictaLine_Product_Implementation_Guide.docx')
print('Created detailed documents without images')
