from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / 'assets'

INK = RGBColor(17, 29, 42)
GREEN = RGBColor(68, 126, 30)
MUTED = RGBColor(84, 96, 106)

def shade(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr(); shd = OxmlElement('w:shd'); shd.set(qn('w:fill'), fill); tcPr.append(shd)

def base(title, subtitle):
    d = Document(); sec = d.sections[0]
    sec.page_width = Inches(8.5); sec.page_height = Inches(11)
    sec.top_margin = Inches(.72); sec.bottom_margin = Inches(.67)
    sec.left_margin = Inches(.78); sec.right_margin = Inches(.78)
    styles = d.styles
    for name in ['Normal','Title','Subtitle','Heading 1','Heading 2']:
        styles[name].font.name = 'Aptos'
    styles['Normal'].font.size = Pt(10.5); styles['Normal'].font.color.rgb = INK
    styles['Normal'].paragraph_format.space_after = Pt(7)
    styles['Normal'].paragraph_format.line_spacing = 1.13
    styles['Title'].font.size = Pt(25); styles['Title'].font.bold = True; styles['Title'].font.color.rgb = RGBColor(0,0,0)
    styles['Title'].paragraph_format.space_after = Pt(8)
    styles['Subtitle'].font.size = Pt(11); styles['Subtitle'].font.color.rgb = RGBColor(0,0,0)
    styles['Subtitle'].paragraph_format.space_after = Pt(14)
    for name,size in [('Heading 1',16),('Heading 2',11.5)]:
        styles[name].font.size = Pt(size); styles[name].font.bold = True; styles[name].font.color.rgb = RGBColor(0,0,0)
        styles[name].paragraph_format.space_before = Pt(12)
        styles[name].paragraph_format.space_after = Pt(5)
        styles[name].paragraph_format.keep_with_next = True
    d.add_paragraph(title, 'Title'); d.add_paragraph(subtitle, 'Subtitle')
    footer=sec.footer.paragraphs[0]; footer.alignment=WD_ALIGN_PARAGRAPH.RIGHT
    run=footer.add_run('PredictaLine  |  December 2026'); run.font.size=Pt(8); run.font.color.rgb=MUTED
    return d

def p(d, text, boldlead=None):
    q=d.add_paragraph()
    if boldlead:
        q.add_run(boldlead).bold=True
    q.add_run(text)
    return q

def bullets(d, items):
    for item in items:
        q=d.add_paragraph(style='List Bullet'); q.add_run(item)

def pic(d, file, caption, width=6.85):
    q=d.add_paragraph(); q.alignment=WD_ALIGN_PARAGRAPH.CENTER
    q.paragraph_format.space_before=Pt(8); q.paragraph_format.space_after=Pt(3)
    q.add_run().add_picture(str(ASSETS/file),width=Inches(width))
    c=d.add_paragraph(caption); c.alignment=WD_ALIGN_PARAGRAPH.CENTER
    for r in c.runs: r.font.size=Pt(8); r.font.color.rgb=MUTED

def table(d, heads, rows, widths=None):
    t=d.add_table(rows=1, cols=len(heads)); t.alignment=WD_TABLE_ALIGNMENT.CENTER
    t.style='Table Grid'
    for i,h in enumerate(heads):
        c=t.rows[0].cells[i]; c.text=h; shade(c,'193043')
        for r in c.paragraphs[0].runs: r.font.bold=True; r.font.color.rgb=RGBColor(255,255,255); r.font.size=Pt(9)
    for j,row in enumerate(rows):
        cells=t.add_row().cells
        for i,val in enumerate(row):
            cells[i].text=val; cells[i].vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
            if j%2: shade(cells[i],'F2F6F7')
            for para in cells[i].paragraphs:
                para.paragraph_format.space_after=Pt(2)
                for run in para.runs: run.font.size=Pt(9)
    if widths:
        for row in t.rows:
            for i,w in enumerate(widths): row.cells[i].width=Inches(w)
    d.add_paragraph().paragraph_format.space_after=Pt(0)

def page(d): d.add_page_break()

m=base('PredictaLine Product Overview','A concise introduction for leadership and market conversations')
p(m,'PredictaLine brings equipment signals, asset context, and machine learning insights into one maintenance workspace. Teams can monitor condition, investigate emerging problems, and plan work before a fault becomes an interruption. The platform combines a live equipment view with a governed data and model process behind it.')
m.add_heading('What customers see',1)
bullets(m,[
    'A fleet dashboard that brings asset health, attention items, condition trends, and predictions together.',
    'An equipment hierarchy that links sites, machines, components, and sensors.',
    'A digital twin workspace with a 3D model view and a relationship graph.',
    'Maintenance insights for unusual behavior, potential faults, and remaining useful life.'
])
pic(m,'dashboard.png','Current frontend dashboard using sample data. The figures illustrate the experience, not a customer outcome.',6.8)
page(m)
m.add_heading('How PredictaLine creates value',1)
p(m,'Sensor readings are collected and turned into consistent, traceable datasets. Predictive models use those datasets to identify changes in behavior, classify likely faults, or estimate useful life. Results can be delivered to the application or to an optional live data stream for timely review.')
table(m,['For the team','Practical benefit'],[
    ('Maintenance','Focus inspections on equipment showing risk and plan work with more context.'),
    ('Operations','See condition and alerts across assets in one view.'),
    ('Reliability','Review trends, model results, and asset relationships together.'),
    ('Leadership','Track adoption and results against site-specific measures such as downtime and response time.')
],[1.55,5.3])
m.add_heading('Designed to fit existing operations',1)
p(m,'PredictaLine can connect to historical equipment readings and, where available, live sensor topics. The asset hierarchy, sensor mapping, units, alert rules, and model choices are configured for each deployment. A pilot can start with a limited set of machines and expand after data quality and operational value are confirmed.')
pic(m,'digital_twin_graph.png','Current frontend relationship graph. Asset condition shown here is sample data.',6.8)
page(m)
m.add_heading('A digital twin that can grow with the product',1)
p(m,'Today, the frontend provides a 3D model viewer and an asset relationship graph. The broader product direction is to combine live condition monitoring with the twin, then support what-if simulation and agentic assistance. These capabilities can help teams examine scenarios and prepare actions while retaining human review for maintenance decisions.')
pic(m,'digital_twin_3d.png','Current 3D model viewer in the frontend. A live condition overlay and simulation are planned capabilities.',6.8)
m.add_heading('A sensible first engagement',1)
p(m,'Select one equipment family and a small number of high-value failure modes. Confirm data access, sensor coverage, and maintenance history; configure the asset and signal mapping; establish a baseline; then assess whether alerts and predictions improve decisions in a measured pilot.')
m.save(ROOT/'PredictaLine_Marketing_Overview.docx')

t=base('PredictaLine Product and Implementation Guide','End to end operating model and onboarding requirements')
p(t,'This guide explains how a company can move from equipment readings to usable maintenance insights in PredictaLine. It covers the information a client supplies, the configuration our team performs, the data and model flow, and the checks needed before an operational rollout. Exact deployment details depend on the client environment and pilot scope.')
t.add_heading('The operating flow at a glance',1)
table(t,['Stage','What happens','Why it matters'],[
    ('Connect','Historical readings are obtained; optional live sensor topics are mapped.','Creates a reliable input for analysis.'),
    ('Prepare','Raw batches are tracked, checked, cleaned, and standardized.','Reduces errors and makes runs reproducible.'),
    ('Learn','Features and models are trained, evaluated, and versioned.','Keeps model decisions auditable.'),
    ('Predict','Approved models provide anomaly, fault, or useful-life results.','Turns readings into maintenance signals.'),
    ('Monitor','Data and model quality are checked over time.','Identifies when a model may need review or retraining.')
],[.82,3.15,2.85])
t.add_heading('What the product supports',1)
p(t,'The backend overview describes scheduled data preparation, automated training, model versions, three prediction types, monitoring, and optional live inference. The frontend shows dashboards, configuration, asset views, alerts, an AI Center, and digital twin views. Some frontend figures and workflows are currently sample or demonstration content; integration must be validated in each deployment.')
page(t)
t.add_heading('What the client and our team provide',1)
table(t,['Client provides','Our team configures and validates'],[
    ('Pilot assets, equipment identifiers, site hierarchy, and ownership.','Asset models, hierarchy, sensor mapping, and workspace views.'),
    ('Historical sensor readings with timestamps, units, and equipment links.','Ingestion schedule, data checks, unit handling, and curated datasets.'),
    ('Available failure labels, maintenance events, work orders, and operating context.','Prediction objective, feature preparation, training runs, and quality gates.'),
    ('Access to approved source systems and optional live telemetry.','Connections, topic mapping, live processing, and result delivery.'),
    ('Subject matter experts and agreed success measures.','Pilot review, alert thresholds, model monitoring, and rollout support.')
],[3.4,3.4])
t.add_heading('A practical onboarding sequence',1)
bullets(t,[
    'Agree on the pilot equipment, maintenance questions, success measures, and decision owners.',
    'Inventory available signals and history; check timestamps, units, gaps, and event labels.',
    'Set up access and create the asset hierarchy, equipment models, and sensor mappings.',
    'Run and review the data preparation process before training any model.',
    'Train candidate models, review quality with domain experts, and approve a version for use.',
    'Connect predictions to the application and, if required, the live stream; test alert and review workflows.',
    'Monitor performance, adjust thresholds, and expand only after pilot evidence supports it.'
])
page(t)
t.add_heading('How the data and ML pipeline works',1)
t.add_heading('1  Collect and track',2)
p(t,'Scheduled jobs extract source readings into a raw storage layer. Every batch has a manifest, a run identifier, and an ingestion boundary. These records make it possible to trace what arrived, retry a failed run, and connect later outputs to the original inputs.')
t.add_heading('2  Validate and organize',2)
p(t,'A curated layer checks required fields, duplicate readings, and supported units. Accepted data is organized by equipment model so the same definitions can feed analysis and training. The raw and curated schedules can be configured independently.')
t.add_heading('3  Prepare features and train',2)
p(t,'A training run prepares features, fits candidate models, tunes settings, records metrics and artifacts, and applies quality checks. Training can start from the application or on a schedule. Each run keeps a unique ID that links its data, experiment results, model version, and deployment history.')
t.add_heading('4  Select a version and predict',2)
p(t,'A model version that passes the agreed checks may become the active version; alternatives remain available for comparison. The platform supports anomaly detection, fault classification, and remaining useful life prediction. Results can be requested through application interfaces. In the optional live setup, incoming sensor readings are grouped into time windows, prepared consistently with training, scored by the active model, and published for downstream use.')
t.add_heading('5  Monitor and improve',2)
p(t,'A separate workflow checks changes in incoming data and model performance. It can recommend retraining; automatic retraining is an optional setting that should follow agreed review and promotion rules.')
page(t)
t.add_heading('The user workflow',1)
p(t,'A user selects a site or asset, checks condition and alerts, opens the equipment view for connected readings and context, and reviews model output before planning an inspection. The twin graph helps navigate relationships. The 3D view can provide visual equipment context when a model is available.')
pic(t,'ai_center.png','Current AI Center frontend using sample insights. Production results require a connected deployment.',6.8)
t.add_heading('Digital twin direction',1)
p(t,'The current frontend includes a 3D model viewer and relationship graph. Live twin monitoring, what-if simulation, and agentic assistance are product directions to be defined and validated for the client use case. A future assistant could propose a maintenance plan, with a person reviewing it before action.')
page(t)
t.add_heading('Configuration decisions before rollout',1)
table(t,['Decision','Questions to settle'],[
    ('Data scope','Which machines, signals, time range, and operating states are in scope?'),
    ('Signal mapping','What are the sensor IDs, units, sampling rates, and optional live topics?'),
    ('Model objective','Is the first goal anomaly detection, fault classification, useful life, or a combination?'),
    ('Quality gate','What performance and review criteria allow a model version to be used?'),
    ('Operations','Who receives alerts, who validates them, and who authorizes maintenance action?'),
    ('Monitoring','How often are data quality, drift, and model performance reviewed?')
],[1.45,5.35])
t.add_heading('Pilot exit criteria',1)
p(t,'A pilot should end with evidence that data arrives reliably, equipment and sensor mapping is correct, results are understandable to maintenance users, and the agreed measures show useful performance. Any expansion should include support ownership, model review cadence, and a process for handling missing or changed signals.')
t.add_heading('Scope note',1)
p(t,'This document describes the platform based on the supplied backend overview and the inspected frontend. It is an implementation guide, not a claim that every frontend screen is already connected to a production backend or that future simulation and agentic features are released.')
t.save(ROOT/'PredictaLine_Product_Implementation_Guide.docx')
print('Created two documents')
