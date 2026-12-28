/**
 * The skill dictionary behind matching. Each entry has one canonical name, the other ways
 * people write it, and its links to other skills:
 *   implies: knowing this skill means knowing those too (Next.js → React → JavaScript); full credit.
 *   related: close substitutes (PostgreSQL ~ MySQL); half credit.
 *
 * Aliases are written in lower case and matched as whole words, so "react" never matches
 * "reactive". Words that are too ambiguous on their own ("go", "c", "r", "express", "spring", "rest") only
 * count in a clear form ("golang", "c programming", "express.js", "spring boot", "rest api").
 * To add a skill, add one line; the unit tests check that every link points at a real entry.
 */

// [canonical, category, aliases, implies, related]  (lists separated by '|')
const ENTRIES = [
  // Languages
  ['JavaScript', 'language', 'js|javascript|es6|es2015|ecmascript|vanilla js', '', 'TypeScript'],
  ['TypeScript', 'language', 'ts|typescript', 'JavaScript', ''],
  ['Python', 'language', 'python|python3|python 3', '', ''],
  ['Java', 'language', 'java|core java|java 8|java 11|java 17|j2ee|java ee|jee', '', 'Kotlin|Scala'],
  ['Kotlin', 'language', 'kotlin', '', 'Java'],
  ['Scala', 'language', 'scala', '', 'Java'],
  ['Go', 'language', 'golang|go lang|go language|go programming', '', ''],
  ['Rust', 'language', 'rust|rustlang|tokio', '', ''],
  ['C', 'language', 'c programming|c language|ansi c|embedded c', '', 'C++'],
  ['C++', 'language', 'c++|cpp|c plus plus', '', 'C'],
  ['C#', 'language', 'c#|csharp|c sharp', '', ''],
  ['Ruby', 'language', 'ruby', '', ''],
  ['PHP', 'language', 'php', '', ''],
  ['Swift', 'language', 'swift|swiftui', '', 'Objective-C'],
  ['Objective-C', 'language', 'objective-c|objc', '', 'Swift'],
  ['Dart', 'language', 'dart', '', ''],
  ['R', 'language', 'r programming|r language|rstudio|r studio|tidyverse|ggplot2', '', ''],
  ['MATLAB', 'language', 'matlab', '', ''],
  ['Perl', 'language', 'perl', '', ''],
  ['Elixir', 'language', 'elixir|phoenix framework', '', ''],
  ['Haskell', 'language', 'haskell', '', ''],
  ['Solidity', 'language', 'solidity', '', ''],
  ['Bash', 'language', 'bash|shell scripting|shell script|shell|zsh|sh scripting', 'Linux', 'PowerShell'],
  ['PowerShell', 'language', 'powershell', '', 'Bash'],
  ['Zig', 'language', 'zig|ziglang', '', 'Rust|C'],
  ['SQL', 'database', 'sql|t-sql|tsql|pl/sql|plsql|pl sql', '', ''],

  // Frontend
  ['HTML', 'frontend', 'html|html5', '', ''],
  ['CSS', 'frontend', 'css|css3', '', ''],
  ['Sass', 'frontend', 'sass|scss|less.js|lesscss', 'CSS', ''], // not bare "less": "less than 30 days"
  ['Tailwind CSS', 'frontend', 'tailwind|tailwindcss|tailwind css', 'CSS', 'Bootstrap'],
  ['Bootstrap', 'frontend', 'bootstrap', 'CSS', 'Tailwind CSS'],
  ['React', 'frontend', 'react|reactjs|react.js|react js|react hooks', 'JavaScript', 'Vue.js|Angular'],
  ['Next.js', 'frontend', 'next.js|nextjs|next js', 'React', 'Nuxt'],
  ['Redux', 'frontend', 'redux|redux toolkit|rtk', 'React', ''],
  ['Vue.js', 'frontend', 'vue|vuejs|vue.js|vue js|vue 3|vuex|pinia', 'JavaScript', 'React|Angular'],
  ['Nuxt', 'frontend', 'nuxt|nuxtjs|nuxt.js', 'Vue.js', 'Next.js'],
  ['Angular', 'frontend', 'angular|angular 2+|angular2', 'TypeScript', 'React|Vue.js|AngularJS'],
  ['AngularJS', 'frontend', 'angularjs|angular.js|angular js', 'JavaScript', 'Angular'],
  ['Svelte', 'frontend', 'svelte|sveltekit', 'JavaScript', 'React|Vue.js'],
  ['jQuery', 'frontend', 'jquery', 'JavaScript', ''],
  ['Webpack', 'frontend', 'webpack|vite|babel|rollup', 'JavaScript', ''],
  ['Material UI', 'frontend', 'material ui|material-ui|mui', 'React', ''],
  ['Three.js', 'frontend', 'three.js|threejs|webgl', 'JavaScript', ''],
  ['Remix', 'frontend', 'remix|remix.run|react router|react router v7', 'React', 'Next.js'],
  ['Astro', 'frontend', 'astro|astro.build', 'JavaScript', 'Next.js'],
  ['shadcn/ui', 'frontend', 'shadcn|shadcn ui|shadcn/ui|radix ui', 'React|Tailwind CSS', 'Material UI'],
  ['TanStack Query', 'frontend', 'tanstack|tanstack query|react query|tanstack router|swr', 'React', ''],
  ['Zustand', 'frontend', 'zustand|jotai|recoil|mobx', 'React', 'Redux'],
  ['Framer Motion', 'frontend', 'framer motion|motion.dev|gsap|web animations', 'JavaScript', ''],
  ['Storybook', 'frontend', 'storybook|component library', '', ''],
  ['Web Accessibility', 'frontend', 'accessibility|web accessibility|a11y|wcag|aria|screen readers', 'HTML', ''],
  ['Micro Frontends', 'frontend', 'micro frontends|micro-frontends|microfrontends|module federation', 'JavaScript', ''],
  ['PWA', 'frontend', 'pwa|progressive web app|progressive web apps|service workers', 'JavaScript', ''],
  ['WebAssembly', 'frontend', 'webassembly|wasm', '', 'Rust'],

  // Backend
  ['Node.js', 'backend', 'node|nodejs|node.js|node js', 'JavaScript', ''],
  ['Express.js', 'backend', 'express.js|expressjs|express js|express framework', 'Node.js', 'NestJS'],
  ['NestJS', 'backend', 'nestjs|nest.js|nest js', 'Node.js|TypeScript', 'Express.js'],
  ['Spring Boot', 'backend', 'spring boot|springboot|spring framework|spring mvc|spring cloud|spring security|spring data', 'Java', ''],
  ['Hibernate', 'backend', 'hibernate|jpa', 'Java', ''],
  ['Django', 'backend', 'django|django rest framework|drf', 'Python', 'Flask|FastAPI'],
  ['Flask', 'backend', 'flask', 'Python', 'Django|FastAPI'],
  ['FastAPI', 'backend', 'fastapi|fast api', 'Python', 'Django|Flask'],
  ['.NET', 'backend', '.net|dotnet|dot net|.net core|asp.net|asp.net core|asp.net mvc|entity framework', 'C#', ''],
  ['Ruby on Rails', 'backend', 'rails|ruby on rails|ror', 'Ruby', ''],
  ['Laravel', 'backend', 'laravel|symfony|codeigniter', 'PHP', ''],
  ['REST APIs', 'backend', 'restful|rest api|rest apis|restful api|restful apis|restful services|web services', '', 'GraphQL|gRPC'],
  ['GraphQL', 'backend', 'graphql|apollo', '', 'REST APIs'],
  ['gRPC', 'backend', 'grpc|protobuf|protocol buffers', '', 'REST APIs'],
  ['Microservices', 'backend', 'microservices|micro services|microservice architecture|microservices architecture', '', ''],
  ['System Design', 'backend', 'system design|distributed systems|scalable systems|high level design|low level design|hld|lld', '', ''],
  ['Data Structures & Algorithms', 'backend', 'data structures|algorithms|dsa|data structures and algorithms', '', ''],
  ['OOP', 'backend', 'oop|oops|object oriented programming|object-oriented programming|object oriented design|design patterns|solid principles', '', ''],
  ['Kafka', 'backend', 'kafka|apache kafka|confluent|kafka streams', '', 'RabbitMQ|AWS SQS'],
  ['RabbitMQ', 'backend', 'rabbitmq|activemq|message queue|message queues', '', 'Kafka'],
  ['WebSockets', 'backend', 'websocket|websockets|socket.io|socketio', '', ''],
  ['Deno', 'backend', 'deno|bun.js|bun runtime|bunjs', 'JavaScript|TypeScript', 'Node.js'],
  ['tRPC', 'backend', 'trpc|hono', 'TypeScript', 'REST APIs|GraphQL'],
  ['Event-Driven Architecture', 'backend', 'event driven|event-driven|event driven architecture|event sourcing|cqrs|pub/sub|pub sub', '', 'Kafka|Microservices'],
  ['Flink', 'data', 'flink|apache flink|stream processing|real-time streaming|kinesis', '', 'Spark|Kafka'],

  // Databases
  ['PostgreSQL', 'database', 'postgresql|postgres|psql', 'SQL', 'MySQL|SQL Server|Oracle'],
  ['MySQL', 'database', 'mysql|mariadb', 'SQL', 'PostgreSQL|SQL Server'],
  ['SQL Server', 'database', 'sql server|mssql|ms sql|microsoft sql server', 'SQL', 'PostgreSQL|MySQL'],
  ['Oracle', 'database', 'oracle|oracle db|oracle database', 'SQL', 'PostgreSQL|SQL Server'],
  ['SQLite', 'database', 'sqlite', 'SQL', ''],
  ['MongoDB', 'database', 'mongodb|mongo|mongoose', '', 'DynamoDB|Cassandra|Firebase'],
  ['DynamoDB', 'database', 'dynamodb|dynamo db', 'AWS', 'MongoDB|Cassandra'],
  ['Cassandra', 'database', 'cassandra|scylladb', '', 'MongoDB|DynamoDB'],
  ['Redis', 'database', 'redis|memcached|caching', '', ''],
  ['Elasticsearch', 'database', 'elasticsearch|elastic search|opensearch|elk|solr|lucene', '', ''],
  ['Firebase', 'database', 'firebase|firestore', '', 'Supabase|MongoDB'],
  ['Supabase', 'database', 'supabase', 'PostgreSQL', 'Firebase'],
  ['Prisma', 'database', 'prisma|sequelize|typeorm|drizzle|drizzle orm', 'SQL', ''],
  ['Neo4j', 'database', 'neo4j|graph database', '', ''],
  ['Vector Databases', 'database', 'vector database|vector databases|vector db|vector search|pinecone|weaviate|qdrant|milvus|chroma|chromadb|pgvector|faiss', '', 'RAG|Elasticsearch'],
  ['ClickHouse', 'database', 'clickhouse|druid|apache pinot', 'SQL', 'Snowflake|BigQuery'],
  ['DuckDB', 'database', 'duckdb|motherduck', 'SQL', 'Pandas'],

  // Cloud & DevOps
  ['AWS', 'cloud', 'aws|amazon web services|ec2|s3|aws lambda|lambda|cloudwatch|iam|rds|eks|ecs', '', 'Azure|GCP'],
  ['AWS SQS', 'cloud', 'sqs|sns|aws sqs', 'AWS', 'Kafka|RabbitMQ'],
  ['Azure', 'cloud', 'azure|microsoft azure|azure devops|aks|azure functions', '', 'AWS|GCP'],
  ['GCP', 'cloud', 'gcp|google cloud|google cloud platform|gke|cloud run', '', 'AWS|Azure'],
  ['Serverless', 'cloud', 'serverless|cloud functions', '', ''],
  ['Vercel', 'cloud', 'vercel|netlify', '', ''],
  ['Docker', 'devops', 'docker|containers|containerization|docker compose|docker-compose|podman', '', 'Kubernetes'],
  ['Kubernetes', 'devops', 'kubernetes|k8s|helm|openshift', 'Docker', ''],
  ['Terraform', 'devops', 'terraform|infrastructure as code|iac|pulumi|cloudformation', '', 'Ansible'],
  ['Ansible', 'devops', 'ansible|chef|puppet', '', 'Terraform'],
  ['CI/CD', 'devops', 'ci/cd|ci cd|cicd|continuous integration|continuous delivery|continuous deployment', '', ''],
  ['Jenkins', 'devops', 'jenkins', 'CI/CD', 'GitHub Actions|GitLab CI'],
  ['GitHub Actions', 'devops', 'github actions', 'CI/CD', 'Jenkins|GitLab CI'],
  ['GitLab CI', 'devops', 'gitlab ci|gitlab-ci|circleci|travis ci|bitbucket pipelines', 'CI/CD', 'Jenkins|GitHub Actions'],
  ['Git', 'tools', 'git|github|gitlab|bitbucket|version control', '', ''],
  ['Linux', 'devops', 'linux|unix|ubuntu|centos|red hat|rhel', '', ''],
  ['Nginx', 'devops', 'nginx|apache http|load balancing|load balancer', '', ''],
  ['Prometheus', 'devops', 'prometheus|grafana|datadog|new relic|monitoring|observability|splunk', '', ''],
  ['SRE', 'devops', 'sre|site reliability|site reliability engineering', '', ''],
  ['Cloudflare', 'cloud', 'cloudflare|cloudflare workers|edge functions|edge computing', '', 'Vercel|Serverless'],
  ['GitOps', 'devops', 'gitops|argo cd|argocd|flux cd|fluxcd|argo workflows', 'Kubernetes', 'CI/CD'],
  ['Service Mesh', 'devops', 'service mesh|istio|linkerd|envoy', 'Kubernetes', ''],
  ['OpenTelemetry', 'devops', 'opentelemetry|otel|distributed tracing|jaeger', '', 'Prometheus'],
  ['Platform Engineering', 'devops', 'platform engineering|internal developer platform|backstage|developer experience|devex', '', 'SRE|Kubernetes'],
  ['FinOps', 'cloud', 'finops|cloud cost optimization|cloud cost management', '', 'AWS|Azure|GCP'],
  ['DevSecOps', 'devops', 'devsecops|sast|dast|snyk|sonarqube|trivy|supply chain security|sbom', 'CI/CD', 'Cybersecurity'],

  // Mobile
  ['Android', 'mobile', 'android|android sdk|android studio|jetpack compose', '', 'iOS'],
  ['iOS', 'mobile', 'ios|xcode|uikit|cocoa', '', 'Android'],
  ['React Native', 'mobile', 'react native|react-native|expo', 'React', 'Flutter'],
  ['Flutter', 'mobile', 'flutter', 'Dart', 'React Native'],
  ['Kotlin Multiplatform', 'mobile', 'kotlin multiplatform|kmp|kmm|compose multiplatform', 'Kotlin', 'Flutter|React Native'],

  // Data & ML
  ['Machine Learning', 'ml', 'machine learning|ml|scikit-learn|scikit learn|sklearn|xgboost|predictive modeling', 'Python', 'Deep Learning'],
  ['Deep Learning', 'ml', 'deep learning|neural networks|cnn|rnn|lstm|transformers', 'Machine Learning', ''],
  ['TensorFlow', 'ml', 'tensorflow|keras', 'Deep Learning', 'PyTorch'],
  ['PyTorch', 'ml', 'pytorch|torch', 'Deep Learning', 'TensorFlow'],
  ['NLP', 'ml', 'nlp|natural language processing|spacy|nltk|hugging face|huggingface', 'Machine Learning', ''],
  ['Computer Vision', 'ml', 'computer vision|opencv|image processing|object detection|yolo|image segmentation', 'Machine Learning', ''],
  ['Generative AI', 'ml', 'generative ai|genai|gen ai|llm|llms|large language models|foundation models|diffusion models|stable diffusion', '', 'NLP'],
  ['MLOps', 'ml', 'mlops|mlflow|kubeflow|model deployment|sagemaker', 'Machine Learning', ''],
  ['Prompt Engineering', 'ml', 'prompt engineering|prompt design|context engineering|prompting', '', 'Generative AI'],
  ['LLM APIs', 'ml', 'openai api|openai|chatgpt api|gpt-4|gpt-4o|gpt-5|anthropic api|claude api|anthropic|gemini api|azure openai|aws bedrock|amazon bedrock|bedrock|vertex ai', 'Generative AI', ''],
  ['RAG', 'ml', 'rag|retrieval augmented generation|retrieval-augmented generation|embeddings|semantic search|graphrag', 'Generative AI', 'Vector Databases'],
  ['LangChain', 'ml', 'langchain|langgraph|llamaindex|llama index|haystack|dspy', 'Generative AI', 'AI Agents'],
  ['AI Agents', 'ml', 'ai agents|ai agent|agentic ai|agentic|agentic workflows|autonomous agents|multi-agent|multi-agent systems|crewai|autogen|openai agents sdk|claude agent sdk|tool calling|function calling', 'Generative AI', 'LangChain|Model Context Protocol'],
  ['Model Context Protocol', 'ml', 'mcp|model context protocol|mcp server|mcp servers|a2a|agent2agent', '', 'AI Agents'],
  ['Fine-tuning', 'ml', 'fine-tuning|fine tuning|finetuning|lora|qlora|peft|rlhf|dpo|instruction tuning', 'Deep Learning', 'Generative AI'],
  ['Open-Source LLMs', 'ml', 'open source llms|open-source llms|local llms|ollama|llama.cpp|vllm|llama|mistral|deepseek|qwen|gemma', 'Generative AI', 'LLM APIs'],
  ['LLMOps', 'ml', 'llmops|llm evaluation|llm evals|evals|ai evals|langsmith|langfuse|guardrails|ai observability', 'Generative AI', 'MLOps'],
  ['AI-Assisted Development', 'tools', 'github copilot|copilot|cursor ai|cursor ide|claude code|windsurf|ai coding|ai coding assistants|ai-assisted development|ai assisted development|vibe coding|codex', '', ''],
  ['Data Science', 'data', 'data science|data scientist|statistical modeling|statistics|hypothesis testing|a/b testing', '', 'Data Analysis'],
  ['Data Analysis', 'data', 'data analysis|data analytics|analytics|exploratory data analysis|eda', '', 'Data Science'],
  ['Pandas', 'data', 'pandas', 'Python', 'NumPy'],
  ['NumPy', 'data', 'numpy|scipy', 'Python', 'Pandas'],
  ['Spark', 'data', 'spark|apache spark|pyspark|spark sql', '', 'Hadoop|Databricks'],
  ['Hadoop', 'data', 'hadoop|hdfs|hive|mapreduce', '', 'Spark'],
  ['Databricks', 'data', 'databricks|delta lake', 'Spark', ''],
  ['Airflow', 'data', 'airflow|apache airflow|dagster|prefect', '', ''],
  ['dbt', 'data', 'dbt|data build tool', 'SQL', ''],
  ['ETL', 'data', 'etl|elt|data pipeline|data pipelines|data warehousing|data warehouse|informatica|talend|ssis', '', ''],
  ['Snowflake', 'data', 'snowflake', 'SQL', 'BigQuery|Redshift'],
  ['BigQuery', 'data', 'bigquery|big query', 'SQL|GCP', 'Snowflake|Redshift'],
  ['Redshift', 'data', 'redshift', 'SQL|AWS', 'Snowflake|BigQuery'],
  ['Tableau', 'data', 'tableau', '', 'Power BI|Looker'],
  ['Power BI', 'data', 'power bi|powerbi|dax', '', 'Tableau|Looker'],
  ['Looker', 'data', 'looker|looker studio|google data studio|metabase|superset', '', 'Tableau|Power BI'],
  ['Excel', 'data', 'excel|ms excel|microsoft excel|advanced excel|vlookup|pivot tables|spreadsheets|google sheets', '', ''],
  ['Polars', 'data', 'polars', 'Python', 'Pandas'],
  ['Streamlit', 'data', 'streamlit|gradio|plotly dash', 'Python', ''],
  ['Data Lakehouse', 'data', 'lakehouse|data lakehouse|apache iceberg|iceberg|apache hudi|data lake|data lakes', '', 'Databricks|Snowflake'],
  ['Microsoft Fabric', 'data', 'microsoft fabric|ms fabric|azure synapse|synapse analytics|azure data factory|adf', '', 'Power BI|Databricks'],
  ['Data Governance', 'data', 'data governance|data quality|data catalog|data lineage|unity catalog|great expectations', '', 'ETL'],

  // Testing & QA
  ['Unit Testing', 'testing', 'unit testing|unit tests|tdd|test driven development|junit|testng|pytest|mockito', '', ''],
  ['Jest', 'testing', 'jest|vitest|mocha|chai|react testing library|testing library', 'Unit Testing|JavaScript', ''],
  ['Selenium', 'testing', 'selenium|webdriver|selenium webdriver', '', 'Cypress|Playwright'],
  ['Cypress', 'testing', 'cypress', 'JavaScript', 'Selenium|Playwright'],
  ['Playwright', 'testing', 'playwright|puppeteer', '', 'Selenium|Cypress'],
  ['Test Automation', 'testing', 'test automation|automation testing|automated testing|qa automation|appium|cucumber|bdd', '', ''],
  ['Manual Testing', 'testing', 'manual testing|functional testing|regression testing|test cases|test planning|uat|quality assurance', '', ''],
  ['API Testing', 'testing', 'api testing|postman|rest assured|soapui', '', ''],
  ['Performance Testing', 'testing', 'performance testing|load testing|jmeter|gatling|k6', '', ''],

  // Security
  ['Cybersecurity', 'security', 'cybersecurity|cyber security|information security|infosec|network security|application security|appsec', '', ''],
  ['Penetration Testing', 'security', 'penetration testing|pentesting|pen testing|ethical hacking|vapt|burp suite|metasploit|owasp', 'Cybersecurity', ''],
  ['OAuth', 'security', 'oauth|oauth2|oauth 2.0|openid connect|oidc|jwt|sso|saml|authentication|passkeys|webauthn', '', ''],
  ['SIEM', 'security', 'siem|soc|security operations|incident response|qradar', 'Cybersecurity', ''],
  ['Cloud Security', 'security', 'cloud security|cspm|cnapp|aws security|azure security|iam policies|wiz|prisma cloud', 'Cybersecurity', 'DevSecOps'],
  ['Zero Trust', 'security', 'zero trust|zero-trust|ztna|sase', 'Cybersecurity', 'OAuth'],
  ['AI Security', 'security', 'ai security|llm security|prompt injection|ai red teaming|ai safety|responsible ai|ai governance', 'Cybersecurity', 'Generative AI'],

  // Embedded & other engineering
  ['Embedded Systems', 'embedded', 'embedded systems|embedded software|firmware|microcontrollers|arm cortex|rtos|arduino|raspberry pi', '', ''],
  ['IoT', 'embedded', 'iot|internet of things|mqtt', '', ''],
  ['Blockchain', 'other', 'blockchain|web3|ethereum|smart contracts', '', ''],
  ['Salesforce', 'other', 'salesforce|apex|sfdc|salesforce crm', '', ''],
  ['SAP', 'other', 'sap|sap abap|abap|sap hana|sap fico|sap mm|sap sd', '', ''],
  ['ServiceNow', 'other', 'servicenow', '', ''],
  ['Unity', 'other', 'unity|unity3d|unreal engine|game development', '', ''],
  ['No-Code Automation', 'other', 'no-code|no code|low-code|low code|n8n|zapier|make.com|webflow|retool|airtable', '', 'RPA'],
  ['RPA', 'other', 'rpa|robotic process automation|uipath|automation anywhere|blue prism|power automate', '', 'No-Code Automation'],

  // Design
  ['Figma', 'design', 'figma', '', 'Sketch|Adobe XD'],
  ['Sketch', 'design', 'sketch app', '', 'Figma|Adobe XD'],
  ['Adobe XD', 'design', 'adobe xd', '', 'Figma|Sketch'],
  ['Adobe Photoshop', 'design', 'photoshop|adobe photoshop|illustrator|adobe illustrator|adobe creative suite|indesign', '', ''],
  ['UI Design', 'design', 'ui design|user interface design|visual design|interaction design|design systems', '', 'UX Design'],
  ['UX Design', 'design', 'ux|ux design|user experience|user research|usability testing|wireframing|wireframes|prototyping|ui/ux|ui ux', '', 'UI Design'],
  ['Canva', 'design', 'canva', '', 'Adobe Photoshop'],
  ['Motion Design', 'design', 'motion design|motion graphics|after effects|premiere pro|video editing|blender|davinci resolve', '', 'Adobe Photoshop'],
  ['Framer', 'design', 'framer|framer sites', '', 'Figma|No-Code Automation'],

  // Product, project & business
  ['Product Management', 'product', 'product management|product manager|product roadmap|roadmapping|product strategy|prd|go-to-market|gtm', '', ''],
  ['Project Management', 'product', 'project management|project manager|program management|pmp|prince2|stakeholder management|delivery management', '', ''],
  ['Agile', 'product', 'agile|agile methodology|scrum|kanban|sprint planning|scaled agile', '', ''],
  ['Jira', 'product', 'jira|confluence|asana|trello', '', ''],
  ['Business Analysis', 'business', 'business analysis|business analyst|requirements gathering|brd|process mapping|gap analysis', '', ''],
  ['Financial Analysis', 'business', 'financial analysis|financial modeling|financial modelling|valuation|fp&a|budgeting|forecasting', '', ''],
  ['Accounting', 'business', 'accounting|tally|gst|taxation|bookkeeping|accounts payable|accounts receivable|ifrs|gaap', '', ''],
  ['Sales', 'business', 'sales|b2b sales|inside sales|business development|lead generation|account management|crm', '', ''],
  ['Customer Success', 'business', 'customer success|customer support|customer service|client relationship', '', ''],
  ['Operations', 'business', 'operations management|supply chain|logistics|procurement|vendor management', '', ''],
  ['Recruitment', 'business', 'recruitment|recruiting|talent acquisition|sourcing|human resources|hr generalist|hr operations|hr management|hr executive|hr recruiter', '', ''],
  ['Digital Marketing', 'marketing', 'digital marketing|performance marketing|google ads|facebook ads|meta ads|sem|ppc|email marketing', '', 'SEO'],
  ['SEO', 'marketing', 'seo|search engine optimization|search engine optimisation|generative engine optimization|answer engine optimization|ai seo', '', 'Digital Marketing'],
  ['Content Writing', 'marketing', 'content writing|copywriting|content marketing|technical writing|blogging', '', ''],
  ['Social Media Marketing', 'marketing', 'social media marketing|social media|smm|community management', '', 'Digital Marketing'],
  ['Google Analytics', 'marketing', 'google analytics|ga4|mixpanel|amplitude', '', 'Data Analysis'],
  ['Growth Marketing', 'marketing', 'growth marketing|growth hacking|product-led growth|plg|lifecycle marketing|retention marketing', '', 'Digital Marketing'],
  ['Product Analytics', 'product', 'product analytics|posthog|funnel analysis|cohort analysis|experimentation', '', 'Google Analytics|Data Analysis'],
];

const split = (s) => (s ? s.split('|').map((x) => x.trim()).filter(Boolean) : []);

/** canonical name → { name, category, aliases, implies, related } */
export const SKILLS = new Map(
  ENTRIES.map(([name, category, aliases, implies, related]) => [
    name,
    { name, category, aliases: split(aliases), implies: split(implies), related: split(related) },
  ]),
);

// related is symmetric even if only one side lists it.
for (const skill of SKILLS.values()) {
  for (const other of skill.related) {
    const o = SKILLS.get(other);
    if (o && !o.related.includes(skill.name)) o.related.push(skill.name);
  }
}

/** skill → skills that imply it (React → Next.js, Redux, React Native…). */
export const IMPLIED_BY = new Map();
for (const skill of SKILLS.values()) {
  for (const parent of skill.implies) {
    if (!IMPLIED_BY.has(parent)) IMPLIED_BY.set(parent, []);
    IMPLIED_BY.get(parent).push(skill.name);
  }
}

/** The form stored in jobs.skillKeys and used to search it. */
export const skillKey = (name) => String(name).trim().toLowerCase();

/**
 * Text → tokens: lower case, separators (including "-" and "/") become spaces, so "React-based"
 * finds React and "CI/CD" reads as "ci cd". "+", "#", "&" and "." stay inside words so "c++",
 * "c#", "fp&a", "node.js" and ".net" survive; trailing sentence dots are dropped.
 */
export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#.&]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/\.+$/, '').replace(/^\.+(?![a-z])/, ''))
    .filter(Boolean);
}

/** Normalised phrase key (also used to compare skills that aren't in the dictionary). */
export const phraseKey = (text) => tokenize(text).join(' ');

// Canonical names that are ordinary words on their own; only their aliases count.
const AMBIGUOUS_NAMES = new Set(['go', 'c', 'r', 'sketch', 'operations']);

/** alias phrase → canonical name; built once per server instance. */
export const ALIASES = new Map();
for (const skill of SKILLS.values()) {
  const own = skill.name.toLowerCase();
  for (const alias of [...(AMBIGUOUS_NAMES.has(own) ? [] : [own]), ...skill.aliases]) {
    const key = phraseKey(alias);
    if (key && !ALIASES.has(key)) ALIASES.set(key, skill.name);
  }
}
export const MAX_ALIAS_WORDS = Math.max(...[...ALIASES.keys()].map((k) => k.split(' ').length));
