/**
 * OMNARIS Local Offline Knowledge Core & Conversational Context Engine.
 *
 * Provides rich, structured, instant on-device explanations across Physics,
 * Chemistry, Biology, Mathematics, Computer Science, AI, Finance, India/World
 * knowledge, and Student Productivity — plus multi-turn follow-up resolution
 * and attached-file analysis with zero network requests.
 */

export interface OfflineKnowledgeEntry {
  id: string;
  title: string;
  domain: string;
  keywords: string[];
  phrases?: string[];
  summary: string;
  keyPoints: string[];
  example: string;
  formulaOrSyntax?: string;
  followUps: string[];
}

export const OFFLINE_KNOWLEDGE_BASE: OfflineKnowledgeEntry[] = [
  {
    id: 'newtons-laws',
    title: "Newton's Laws of Motion",
    domain: 'Physics',
    keywords: ['newton', 'motion', 'inertia', 'force', 'acceleration', 'momentum', 'action', 'reaction'],
    phrases: ['newtons law', "newton's law", 'laws of motion', 'first law of motion', 'second law of motion', 'third law of motion'],
    summary:
      "Sir Isaac Newton's three laws of motion describe the exact relationship between the forces acting on an object and its resulting motion.",
    keyPoints: [
      '**1st Law (Law of Inertia)**: An object at rest stays at rest, and an object in motion keeps moving at constant velocity unless acted on by a net external force.',
      '**2nd Law (Law of Acceleration)**: Net force equals mass times acceleration (`F = m × a`), or more generally rate of change of momentum (`F = dp/dt`).',
      '**3rd Law (Action–Reaction)**: For every action force exerted by object A on object B, object B exerts an equal and opposite reaction force on object A (`F_AB = −F_BA`).',
    ],
    example:
      '**Real-world examples**: (1) Passengers lurch forward when a bus brakes suddenly (inertia). (2) Pushing an empty shopping cart accelerates it much faster than a loaded cart with the same push (`a = F/m`). (3) A rocket pushes exhaust gas downward and the gas pushes the rocket upward (action–reaction).',
    formulaOrSyntax: '`F_net = m · a` · `p = m · v` · `F_AB = −F_BA`',
    followUps: ['Give me a practice problem on Newton’s laws', 'Explain kinetic and potential energy', 'Quiz me on Newton’s laws'],
  },
  {
    id: 'gravity-relativity',
    title: 'Gravity & Einstein’s Relativity',
    domain: 'Physics',
    keywords: ['gravity', 'gravitation', 'relativity', 'einstein', 'spacetime', 'black hole', 'orbit', 'mass', 'light'],
    phrases: ['general relativity', 'special relativity', 'universal gravitation', 'what is gravity'],
    summary:
      'Gravity is the fundamental attraction between mass-energy described classically by Newton and geometrically as curved spacetime by Einstein.',
    keyPoints: [
      '**Newton’s Universal Gravitation**: Every two masses attract each other with force `F = G · (m₁ · m₂) / r²`, where `G = 6.674 × 10⁻¹¹ N·m²/kg²`.',
      '**Special Relativity (1905)**: The speed of light in vacuum (`c ≈ 3 × 10⁸ m/s`) is constant for all observers, leading to time dilation, length contraction, and `E = mc²`.',
      '**General Relativity (1915)**: Mass and energy curve the fabric of 4D spacetime; planets and light rays follow the straightest paths (geodesics) through that curvature.',
    ],
    example:
      'GPS satellites must adjust their atomic clocks for both special-relativistic velocity slowdown and general-relativistic weaker gravity—without these corrections, GPS positions would drift by ~10 km per day.',
    formulaOrSyntax: '`F = G·m₁·m₂ / r²` · `E = m·c²` · `g ≈ 9.81 m/s²`',
    followUps: ['Explain black holes and event horizons', 'Tell me about the Solar System', 'Solve a physics problem'],
  },
  {
    id: 'thermodynamics',
    title: 'Laws of Thermodynamics',
    domain: 'Physics',
    keywords: ['thermodynamics', 'entropy', 'heat', 'temperature', 'enthalpy', 'carnot', 'thermal', 'kelvin'],
    phrases: ['laws of thermodynamics', 'first law of thermodynamics', 'second law of thermodynamics', 'what is entropy'],
    summary:
      'Thermodynamics governs how heat, work, temperature, and internal energy transform inside physical and chemical systems.',
    keyPoints: [
      '**0th Law (Thermal Equilibrium)**: If A is in thermal equilibrium with C, and B is with C, then A and B are at the same temperature.',
      '**1st Law (Energy Conservation)**: Energy cannot be created or destroyed: `ΔU = Q − W` (change in internal energy = heat added − work done by the system).',
      '**2nd Law (Entropy)**: The total entropy (disorder) of an isolated system never decreases (`ΔS ≥ 0`); heat flows spontaneously from hot to cold.',
      '**3rd Law (Absolute Zero)**: As temperature approaches `0 K` (`−273.15 °C`), the entropy of a perfect crystal approaches zero.',
    ],
    example:
      'A refrigerator moves heat from its cold interior to a warmer kitchen only because electrical work is supplied to the compressor—and the total heat dumped into the room is greater than the heat removed.',
    formulaOrSyntax: '`ΔU = Q − W` · `η_Carnot = 1 − (T_cold / T_hot)`',
    followUps: ['Explain Ideal Gas Law', 'Convert 300 K to Celsius', 'Quiz me on thermodynamics'],
  },
  {
    id: 'electricity-magnetism',
    title: 'Electricity, Circuits & Electromagnetism',
    domain: 'Physics',
    keywords: ['electricity', 'circuit', 'voltage', 'current', 'resistance', 'ohm', 'magnetism', 'maxwell', 'capacitor', 'inductor', 'watt'],
    phrases: ['electric current', 'series and parallel', 'electromagnetic induction', 'ohms law'],
    summary:
      'Electricity and magnetism are unified aspects of electromagnetism: moving electric charges create magnetic fields, and changing magnetic fields induce electric currents.',
    keyPoints: [
      '**Ohm’s Law**: `V = I × R` links Voltage (Volts), Current (Amps), and Resistance (Ohms). Electrical power is `P = V × I = I²R = V²/R`.',
      '**Series vs Parallel**: In series, current is identical and `R_total = R₁ + R₂`. In parallel, voltage is identical and `1/R_total = 1/R₁ + 1/R₂`.',
      '**Faraday’s Law**: A changing magnetic flux through a coil induces an electromotive force (the principle behind generators and transformers).',
    ],
    example:
      'Household appliances are wired in parallel (230 V in India / 120 V in the US) so every device gets full voltage and turning off one light does not shut off the rest.',
    formulaOrSyntax: '`V = I·R` · `P = V·I` · `ε = −dΦ_B/dt`',
    followUps: ['Give me a circuit resistance example', 'Explain semiconductors', 'Draw a diagram of a circuit'],
  },
  {
    id: 'quantum-mechanics',
    title: 'Quantum Mechanics Fundamentals',
    domain: 'Physics',
    keywords: ['quantum', 'wavefunction', 'schrodinger', 'heisenberg', 'uncertainty', 'superposition', 'entanglement', 'photon', 'qubit'],
    phrases: ['quantum mechanics', 'quantum physics', 'quantum computing', 'wave particle duality'],
    summary:
      'Quantum mechanics describes nature at atomic and subatomic scales where energy comes in discrete packets (quanta) and particles exhibit both wave and particle properties.',
    keyPoints: [
      '**Wave–Particle Duality**: Light and matter (photons, electrons) behave as waves when propagating (interference) and particles when detected (`E = h·f`, `λ = h/p`).',
      '**Superposition**: A quantum state can exist as a linear combination of basis states until measured (`|ψ⟩ = α|0⟩ + β|1⟩`).',
      '**Heisenberg Uncertainty Principle**: Position and momentum cannot both be known with arbitrary precision simultaneously (`Δx · Δp ≥ ℏ/2`).',
      '**Entanglement**: Correlated quantum particles share a joint state such that measuring one immediately determines the correlated outcome of the other.',
    ],
    example:
      'Modern transistors, LEDs, lasers, solar cells, and MRI scanners all operate directly on quantum mechanics—especially electron energy bands and quantum tunneling.',
    formulaOrSyntax: '`E = h·ν` · `Δx·Δp ≥ ℏ/2` · `iℏ ∂ψ/∂t = Ĥψ`',
    followUps: ['Explain qubits vs classical bits', 'Tell me about Silicon element', 'Quiz me on quantum physics'],
  },
  {
    id: 'solar-system-space',
    title: 'The Solar System & Milky Way Galaxy',
    domain: 'Astronomy',
    keywords: ['solar', 'planet', 'planets', 'sun', 'moon', 'mars', 'jupiter', 'saturn', 'galaxy', 'milky way', 'universe', 'space', 'star', 'astronomy'],
    phrases: ['solar system', 'milky way', 'planets in order', 'how big is the sun'],
    summary:
      'Our Solar System formed ~4.6 billion years ago inside the Orion Spur of the Milky Way galaxy and contains the Sun, 8 planets, dwarf planets, moons, asteroids, and comets.',
    keyPoints: [
      '**Inner Rocky Planets**: Mercury, Venus, Earth, Mars — dense silicate/metallic worlds close to the Sun.',
      '**Outer Giant Planets**: Jupiter & Saturn (gas giants) and Uranus & Neptune (ice giants).',
      '**The Sun**: A G-type main-sequence star holding 99.86% of the Solar System’s mass, powered by nuclear fusion converting hydrogen into helium in its core.',
      '**Milky Way**: A barred spiral galaxy ~100,000 light-years across containing 100–400 billion stars orbiting Sagittarius A* (a supermassive black hole).',
    ],
    example:
      'Sunlight takes ~8 minutes 20 seconds to reach Earth (1 AU ≈ 149.6 million km), whereas light from the nearest neighboring star Proxima Centauri takes 4.24 years.',
    followUps: ['Draw a diagram of the Solar System', 'Explain gravity and orbits', 'Tell me about Hydrogen element'],
  },
  {
    id: 'photosynthesis',
    title: 'Photosynthesis',
    domain: 'Biology',
    keywords: ['photosynthesis', 'chlorophyll', 'chloroplast', 'glucose', 'sunlight', 'calvin', 'stomata', 'plant', 'plants'],
    phrases: ['how does photosynthesis work', 'what is photosynthesis', 'light reaction', 'calvin cycle'],
    summary:
      'Photosynthesis is the biochemical process by which plants, algae, and cyanobacteria convert light energy, water, and carbon dioxide into glucose and oxygen.',
    keyPoints: [
      '**Balanced Equation**: `6 CO₂ + 6 H₂O + Light Energy → C₆H₁₂O₆ (Glucose) + 6 O₂`.',
      '**Stage 1 — Light-Dependent Reactions (Thylakoid membranes)**: Chlorophyll absorbs sunlight, splits water (`H₂O`), releases `O₂`, and produces energy carriers `ATP` and `NADPH`.',
      '**Stage 2 — Calvin Cycle / Light-Independent Reactions (Stroma)**: Uses `ATP` and `NADPH` to fix atmospheric `CO₂` into 3-carbon sugars that form glucose.',
    ],
    example:
      'On a sunny day, microscopic leaf pores called stomata open to absorb `CO₂` and release `O₂`, fueling virtually all food webs and maintaining Earth’s breathable atmosphere.',
    formulaOrSyntax: '`6CO₂ + 6H₂O + hv → C₆H₁₂O₆ + 6O₂`',
    followUps: ['Draw a diagram of photosynthesis', 'Compare photosynthesis and cellular respiration', 'Make flashcards about photosynthesis'],
  },
  {
    id: 'cellular-respiration',
    title: 'Cellular Respiration & ATP',
    domain: 'Biology',
    keywords: ['respiration', 'mitochondria', 'atp', 'glycolysis', 'krebs', 'citric acid', 'aerobic', 'anaerobic', 'cell'],
    phrases: ['cellular respiration', 'what is atp', 'powerhouse of the cell'],
    summary:
      'Cellular respiration breaks down glucose inside cells to harvest chemical energy stored in ATP (adenosine triphosphate), the universal energy currency of life.',
    keyPoints: [
      '**Glycolysis (Cytoplasm)**: Splits 1 glucose (6C) into 2 pyruvate (3C), yielding 2 net ATP and 2 NADH (works with or without oxygen).',
      '**Citric Acid / Krebs Cycle (Mitochondrial matrix)**: Oxidizes acetyl-CoA, releasing `CO₂` and charging NADH & FADH₂.',
      '**Oxidative Phosphorylation (Inner mitochondrial membrane)**: Electron transport chain + ATP synthase generate ~26–28 ATP, totaling **~30–32 ATP per glucose**.',
    ],
    example:
      'During an intense sprint when oxygen supply lags behind muscle demand, cells switch briefly to anaerobic fermentation, producing 2 ATP quickly along with lactate.',
    formulaOrSyntax: '`C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + ~32 ATP`',
    followUps: ['Explain photosynthesis', 'Explain DNA and genetics', 'Quiz me on cellular respiration'],
  },
  {
    id: 'dna-genetics',
    title: 'DNA, RNA & Genetics',
    domain: 'Biology',
    keywords: ['dna', 'rna', 'gene', 'genes', 'genetics', 'chromosome', 'protein', 'mutation', 'crispr', 'nucleotide', 'heredity'],
    phrases: ['what is dna', 'central dogma', 'protein synthesis', 'base pairing'],
    summary:
      'DNA (deoxyribonucleic acid) is the double-helix molecule that stores hereditary instructions using four chemical bases: Adenine (A), Thymine (T), Cytosine (C), and Guanine (G).',
    keyPoints: [
      '**Base-Pairing Rules**: In DNA, `A` pairs with `T` (2 H-bonds) and `C` pairs with `G` (3 H-bonds). In RNA, Uracil (`U`) replaces Thymine (`T`).',
      '**Central Dogma**: `DNA → (Transcription) → mRNA → (Translation at Ribosome) → Protein`.',
      '**Codons**: Every 3 mRNA nucleotides form a codon specifying one amino acid (e.g., `AUG` is the start codon for Methionine).',
    ],
    example:
      'Human cells pack ~3 billion base pairs into 23 pairs of chromosomes; a single-letter change in the hemoglobin beta-globin gene causes sickle-cell trait/disease.',
    followUps: ['Explain evolution and natural selection', 'Make flashcards about DNA', 'Explain cellular respiration'],
  },
  {
    id: 'chemical-bonding',
    title: 'Atomic Structure, Chemical Bonding & Acids/Bases',
    domain: 'Chemistry',
    keywords: ['bond', 'bonding', 'ionic', 'covalent', 'metallic', 'acid', 'base', 'ph', 'molecule', 'atom', 'electron', 'mole', 'stoichiometry'],
    phrases: ['chemical bonding', 'ionic vs covalent', 'ph scale', 'what is an atom'],
    summary:
      'Atoms form chemical bonds to achieve stable valence electron shells (typically an octet), giving rise to ionic salts, covalent molecules, and metallic lattices.',
    keyPoints: [
      '**Ionic Bonds**: Transfer of electrons between a metal and non-metal producing electrostatic attraction between cations and anions (e.g., `NaCl`).',
      '**Covalent Bonds**: Sharing of electron pairs between non-metals (e.g., `H₂O`, `CO₂`, `CH₄`); unequal sharing creates polar molecules.',
      '**pH Scale (0–14)**: Measures hydrogen-ion concentration (`pH = −log₁₀[H⁺]`). `< 7` is acidic (lemon, HCl), `7` is neutral (pure water), `> 7` is basic/alkaline (soap, NaOH).',
    ],
    example:
      'Mixing an acid (`HCl`) and a base (`NaOH`) produces a neutralization reaction yielding salt and water: `HCl + NaOH → NaCl + H₂O`.',
    formulaOrSyntax: '`pH = −log₁₀[H⁺]` · `n = mass / molar_mass` · `N_A = 6.022 × 10²³`',
    followUps: ['Tell me about Carbon element', 'Tell me about Oxygen element', 'Explain Ideal Gas Law'],
  },
  {
    id: 'machine-learning-ai',
    title: 'Artificial Intelligence, Machine Learning & LLMs',
    domain: 'Computer Science & AI',
    keywords: ['ai', 'artificial intelligence', 'machine learning', 'ml', 'deep learning', 'neural', 'transformer', 'llm', 'gpt', 'model', 'training', 'gradient', 'backpropagation'],
    phrases: ['machine learning', 'artificial intelligence', 'neural network', 'how does ai work', 'large language model'],
    summary:
      'Machine Learning enables computers to learn patterns from data instead of relying solely on hard-coded rules, powering vision, speech, recommendations, and modern LLMs.',
    keyPoints: [
      '**Three Core Paradigms**: Supervised learning (labeled input→output pairs), Unsupervised learning (clustering & embeddings), and Reinforcement learning (rewards from environment actions).',
      '**Neural Networks & Backpropagation**: Layers of weighted linear transforms + nonlinear activations (ReLU/GELU) adjust weights using gradient descent to minimize loss.',
      '**Transformers & Attention**: Self-attention lets each token attend to all other tokens in parallel, enabling long-context reasoning in modern language models.',
      '**Bias, Overfitting & Generalization**: Split data into train/validation/test sets and use regularization/dropout so the model generalizes to unseen inputs.',
    ],
    example:
      'An email spam filter trains on thousands of labeled emails (supervised learning), learns token weights indicative of spam, and scores new incoming messages in milliseconds.',
    formulaOrSyntax: '`Attention(Q,K,V) = softmax(Q·Kᵀ / √d_k) · V`',
    followUps: ['Write Python code for a simple perceptron', 'Explain Big-O time complexity', 'Compare supervised vs unsupervised learning'],
  },
  {
    id: 'python-programming',
    title: 'Python Programming Essentials',
    domain: 'Programming',
    keywords: ['python', 'pip', 'pandas', 'numpy', 'django', 'flask', 'list comprehension', 'decorator', 'generator', 'tuple', 'dict'],
    phrases: ['learn python', 'what is python', 'python basics', 'python vs javascript'],
    summary:
      'Python is a readable, high-level, dynamically typed language widely used for AI/ML, data science, backend APIs, automation, and scientific computing.',
    keyPoints: [
      '**Core Data Structures**: `list` (mutable ordered), `tuple` (immutable ordered), `dict` (hash map `key: value`), and `set` (unique elements, `O(1)` membership).',
      '**Pythonic Idioms**: List comprehensions `[x*x for x in nums if x > 0]`, context managers (`with open(...) as f:`), and f-strings (`f"Result: {val}"`).',
      '**Ecosystem**: `NumPy`/`Pandas` for data, `PyTorch`/`scikit-learn` for AI, `FastAPI`/`Django` for web APIs.',
    ],
    example:
      '```python\ndef word_frequency(text: str) -> dict[str, int]:\n    counts: dict[str, int] = {}\n    for word in text.lower().split():\n        counts[word] = counts.get(word, 0) + 1\n    return counts\n```',
    followUps: ['Write a Python function for fibonacci', 'Write Python binary search code', 'Compare Python vs JavaScript'],
  },
  {
    id: 'javascript-react',
    title: 'JavaScript, TypeScript & React Architecture',
    domain: 'Programming',
    keywords: ['javascript', 'typescript', 'react', 'nodejs', 'node', 'async', 'await', 'promise', 'closure', 'dom', 'html', 'css', 'frontend'],
    phrases: ['what is javascript', 'what is react', 'async await', 'event loop'],
    summary:
      'JavaScript runs natively in every browser (and on servers via Node.js); TypeScript adds static type safety, and React builds reactive UIs from composable functions and hooks.',
    keyPoints: [
      '**Event Loop & Async/Await**: JavaScript is single-threaded with a non-blocking event loop; `async/await` lets asynchronous Promises read like clean sequential code.',
      '**React Core Hooks**: `useState` for local state, `useEffect` for side effects & cleanup, `useMemo`/`useCallback` for referential stability, and `useRef` for mutable DOM/timer handles.',
      '**TypeScript Discipline**: Define explicit interfaces for API payloads and component props to catch undefined-access bugs before runtime.',
    ],
    example:
      '```ts\nasync function fetchJson<T>(url: string): Promise<T> {\n  const res = await fetch(url);\n  if (!res.ok) throw new Error(`HTTP ${res.status}`);\n  return (await res.json()) as T;\n}\n```',
    followUps: ['Build a calculator web app', 'Fix React useEffect infinite loop', 'Write a JavaScript debounce function'],
  },
  {
    id: 'databases-sql',
    title: 'Databases, SQL & System Design',
    domain: 'Computer Science',
    keywords: ['sql', 'database', 'postgres', 'postgresql', 'mysql', 'nosql', 'mongodb', 'firestore', 'index', 'join', 'acid', 'rest', 'api', 'http', 'docker', 'git'],
    phrases: ['sql vs nosql', 'what is sql', 'how do databases work', 'rest api', 'what is git'],
    summary:
      'Relational SQL databases store structured tables with ACID transactions and joins, while NoSQL stores excel at flexible documents, key-value caches, and horizontal scale.',
    keyPoints: [
      '**ACID Properties**: Atomicity (all-or-nothing), Consistency (valid constraints), Isolation (concurrent safety), and Durability (survives crashes).',
      '**Indexing**: B-Tree indexes turn `O(n)` full table scans into `O(log n)` lookups on frequently filtered columns (`WHERE`, `JOIN`, `ORDER BY`).',
      '**Parameterized Queries**: Always bind user inputs as parameters (`$1`, `?`) rather than string concatenation to prevent SQL injection.',
    ],
    example:
      '```sql\nSELECT u.name, COUNT(o.id) AS orders\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\nGROUP BY u.id, u.name\nORDER BY orders DESC;\n```',
    followUps: ['Write SQL queries for joins', 'Explain Big-O time complexity', 'Fix CORS error'],
  },
  {
    id: 'calculus-algebra',
    title: 'Calculus, Linear Algebra & Statistics',
    domain: 'Mathematics',
    keywords: ['calculus', 'derivative', 'integral', 'limit', 'matrix', 'matrices', 'vector', 'eigenvalue', 'probability', 'statistics', 'mean', 'median', 'standard deviation', 'trigonometry', 'sin', 'cos'],
    phrases: ['what is calculus', 'linear algebra', 'probability and statistics', 'what is a derivative', 'what is an integral'],
    summary:
      'Calculus studies continuous change (derivatives) and accumulation (integrals); Linear Algebra models multidimensional spaces and transformations; Statistics quantifies uncertainty and data distributions.',
    keyPoints: [
      '**Derivatives**: Measure instantaneous rate of change / slope (`d/dx [xⁿ] = n·xⁿ⁻¹`, Product Rule, Chain Rule).',
      '**Integrals**: Measure signed area under a curve (`∫ xⁿ dx = xⁿ⁺¹/(n+1) + C`); linked to derivatives via the Fundamental Theorem of Calculus.',
      '**Linear Algebra**: Matrices transform vectors (`y = Ax`); determinants measure volume scaling (`det(A) ≠ 0` means invertible).',
      '**Probability & Statistics**: Mean (average), Median (middle value, robust to outliers), Variance `σ²`, and Bayes’ Theorem `P(A|B) = P(B|A)P(A)/P(B)`.',
    ],
    example:
      'Try asking me directly offline: *"Differentiate 3x^3 - 2x^2 + 5x"*, *"Integrate x^2 + 2x from 0 to 3"*, *"Determinant of [[4, 7], [2, 6]]"*, or *"Solve x^2 - 5x + 6 = 0"* — I will compute the exact verified answer!',
    formulaOrSyntax: '`d/dx(xⁿ) = n·xⁿ⁻¹` · `P(A|B) = P(B|A)P(A) / P(B)`',
    followUps: ['Differentiate 3x^3 - 2x^2 + 5x', 'Integrate x^2 + 2x from 0 to 3', 'Determinant of [[4, 7], [2, 6]]'],
  },
  {
    id: 'finance-trading',
    title: 'Stock Market, Trading & Personal Finance',
    domain: 'Finance & Economics',
    keywords: ['stock', 'stocks', 'trading', 'trade', 'invest', 'investing', 'market', 'crypto', 'forex', 'options', 'candlestick', 'inflation', 'gdp', 'economics', 'compound', 'budget', 'portfolio'],
    phrases: ['how to trade', 'stock market', 'risk management', 'compound interest', 'personal finance'],
    summary:
      'Sound trading and investing rely on disciplined risk management, understanding market structure, diversification, and long-term compounding—never gambling on tips.',
    keyPoints: [
      '**1%–2% Risk Rule**: Never risk more than 1–2% of total capital on a single trade; always define your stop-loss and target before entering (`Risk:Reward ≥ 1:2`).',
      '**Order Types**: Market orders execute immediately at current price; Limit orders execute only at your price or better; Stop-Loss orders cap downside automatically.',
      '**Fundamental vs Technical**: Fundamentals analyze revenue growth, free cash flow, P/E ratio, and moat; Technicals analyze trend, volume, support/resistance, and moving averages.',
      '**Compounding**: `A = P(1 + r/n)^(nt)` — consistent low-cost index investing + time beats erratic short-term speculation for most people.',
    ],
    example:
      'With a ₹1,00,000 account and a 1% max risk rule (₹1,000), if your entry is ₹500 and stop-loss is ₹480 (₹20 risk/share), your disciplined position size is `1000 / 20 = 50 shares`.',
    formulaOrSyntax: '`Position Size = (Account × Risk%) / |Entry − StopLoss|`',
    followUps: ['Calculate 15% of 100000', 'Create a personal budget document', 'Explain inflation and GDP'],
  },
  {
    id: 'india-karnataka',
    title: 'India & Karnataka Knowledge Guide',
    domain: 'Geography & Civics',
    keywords: ['india', 'karnataka', 'bengaluru', 'bangalore', 'mysuru', 'mysore', 'mangaluru', 'hampi', 'constitution', 'parliament', 'rupee', 'isro'],
    phrases: ['about india', 'about karnataka', 'capital of karnataka', 'history of karnataka'],
    summary:
      'India is the world’s largest democracy (28 states, 8 Union Territories), and Karnataka in southwestern India is a premier hub for technology, aerospace, heritage, and biodiversity.',
    keyPoints: [
      '**Karnataka Highlights**: Capital **Bengaluru** (India’s Silicon Valley & ISRO/IISc hub), cultural capital **Mysuru**, coastal port **Mangaluru**, and UNESCO World Heritage sites **Hampi** & **Pattadakal**.',
      '**Geography**: Spans the Western Ghats biodiversity hotspot, Deccan Plateau, and Arabian Sea coast (Karavali), with major rivers Kaveri, Krishna, Tungabhadra, and Sharavathi.',
      '**Indian Constitution**: Adopted 26 Nov 1949, effective 26 Jan 1950 (Republic Day); drafted by the committee chaired by Dr. B. R. Ambedkar with Fundamental Rights & Parliamentary democracy.',
    ],
    example:
      'Ask me offline: *"Route from Bengaluru to Mysuru"*, *"Open offline map of Karnataka"*, or *"Distance from Bengaluru to Mangaluru"* for instant geodesic routes and map pins!',
    followUps: ['Open offline map of Karnataka', 'Route from Bengaluru to Mysuru', 'Open offline map of India'],
  },
  {
    id: 'study-productivity',
    title: 'High-Retention Study System & Exam Strategy',
    domain: 'Learning & Productivity',
    keywords: ['study', 'exam', 'exams', 'focus', 'pomodoro', 'memory', 'memorize', 'procrastination', 'notes', 'revision', 'timetable', 'schedule', 'motivation', 'motivate'],
    phrases: ['how to study', 'study plan', 'study tips', 'stop procrastinating', 'improve focus', 'motivate me'],
    summary:
      'Evidence-based learning replaces passive rereading with active retrieval, spaced intervals, and focused time blocks to double retention in half the hours.',
    keyPoints: [
      '**Active Recall**: Close the book and write or explain everything you remember from memory before checking—struggling to retrieve strengthens neural pathways.',
      '**Spaced Repetition**: Review new concepts at expanding intervals: Day 1 → Day 3 → Day 7 → Day 21.',
      '**Feynman Technique**: Explain a topic in simple plain language as if teaching a 12-year-old; any spot where you hesitate reveals the exact gap to fix.',
      '**Focused Blocks (25/5 or 50/10)**: Pair a 25- or 50-minute focus timer with ambient study soundscapes (available in OlymGate’s top bar!) and zero phone notifications.',
    ],
    example:
      'Spend 15 minutes reading a chapter, 20 minutes solving 5 problems without peeking at solutions, and 10 minutes converting the hardest ideas into Q&A flashcards.',
    followUps: ['Write a 7-day study plan document', 'Make flashcards about photosynthesis', 'Give me a daily motivation boost'],
  },
  {
    id: 'leadership-geopolitics',
    title: 'Strategic Leadership & Crisis Decision Framework',
    domain: 'Strategy & Leadership',
    keywords: ['president', 'war', 'russia', 'ukraine', 'geopolitics', 'diplomacy', 'leader', 'leadership', 'crisis', 'decision', 'strategy', 'government', 'democracy'],
    phrases: ['if you were president', 'russia and ukraine', 'crisis management', 'how to be a leader'],
    summary:
      'Effective executive leadership in high-stakes crises balances immediate humanitarian protection, strategic deterrence, alliance diplomacy, and long-term economic stability.',
    keyPoints: [
      '**1. Intelligence & Facts First**: Separate verified ground intelligence from propaganda; establish clear red lines and escalation ladders.',
      '**2. Protect Civilians & Supply Chains**: Secure humanitarian corridors, energy resilience, food supply chains, and cyber-infrastructure defense.',
      '**3. Coalition Diplomacy**: Build broad multilateral alignment rather than acting alone—combine credible deterrence with realistic off-ramps for a durable peace settlement.',
      '**4. Second-Order Thinking**: Evaluate 6-month and 5-year consequences on inflation, alliances, deterrence, and domestic trust before committing.',
    ],
    example:
      'You can also practice live multi-turn strategic crisis simulations inside OlymGate’s **Skills Arena → Leadership Simulator** right in the left sidebar!',
    followUps: ['Create a leadership strategy brief', 'Explain macroeconomics and inflation', 'Give me a decision-making checklist'],
  },
  {
    id: 'career-interview',
    title: 'Career, Resume & Technical Interview Mastery',
    domain: 'Career',
    keywords: ['resume', 'cv', 'interview', 'job', 'internship', 'career', 'salary', 'portfolio', 'linkedin', 'startup', 'business', 'entrepreneur'],
    phrases: ['prepare for interview', 'write a resume', 'get an internship', 'start a startup'],
    summary:
      'Standing out in internships, engineering roles, and startups comes down to demonstrable proof-of-work, crisp STAR storytelling, and measurable impact.',
    keyPoints: [
      '**STAR Method for Behavioral Interviews**: **S**ituation (brief context) → **T**ask (your goal) → **A**ction (specific steps YOU took) → **R**esult (quantified outcome).',
      '**Impact-First Resume Bullets**: Use `Action Verb + What You Built + Measurable Result` (e.g., *"Built offline caching engine reducing page load time by 62%"*).',
      '**Proof of Work**: Ship 2–3 real deployed projects with clean READMEs, tests, and live demos rather than 10 unfinished tutorials.',
    ],
    example:
      'Ask me offline: *"Create a resume template for a software engineering student"* or *"Write a cover letter for an AI internship"* and I will generate a downloadable `.doc` & `.md` file!',
    followUps: ['Create a resume template', 'Write a cover letter for an internship', 'Explain Big-O time complexity'],
  },
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/**
 * Finds the strongest matching knowledge entry in the offline encyclopedia.
 */
export function matchOfflineKnowledge(prompt: string): OfflineKnowledgeEntry | null {
  const lower = prompt.toLowerCase();
  const tokens = new Set(tokenize(prompt));

  let best: OfflineKnowledgeEntry | null = null;
  let bestScore = 0;

  for (const entry of OFFLINE_KNOWLEDGE_BASE) {
    let score = 0;

    if (entry.phrases) {
      for (const phrase of entry.phrases) {
        if (lower.includes(phrase)) {
          score += 6;
        }
      }
    }

    for (const kw of entry.keywords) {
      if (kw.includes(' ')) {
        if (lower.includes(kw)) score += 4;
      } else if (tokens.has(kw)) {
        score += 3;
      } else if (kw.length >= 5 && lower.includes(kw)) {
        score += 2;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }

  return bestScore >= 3 ? best : null;
}

export function formatKnowledgeAnswer(entry: OfflineKnowledgeEntry, prompt: string): string {
  const lower = prompt.toLowerCase();
  const wantsShort = /\b(brief|short|tldr|tl;dr|quick|simple|simply|eli5|like i'?m 5|like i am 5)\b/.test(lower);

  if (wantsShort) {
    return [
      `### ${entry.title} (Simple Overview)`,
      entry.summary,
      '',
      `- **Core Idea**: ${entry.keyPoints[0].replace(/^\*\*[^*]+\*\*:\s*/, '')}`,
      `- **Example**: ${entry.example.replace(/^\*\*[^*]+\*\*:\s*/, '')}`,
      entry.formulaOrSyntax ? `- **Key Formula**: ${entry.formulaOrSyntax}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `### ${entry.title}`,
    entry.summary,
    '',
    '#### Key Concepts',
    ...entry.keyPoints.map((pt) => `- ${pt}`),
    entry.formulaOrSyntax ? `\n**Key Formula / Reference**: ${entry.formulaOrSyntax}` : null,
    '',
    '#### Example & Application',
    entry.example,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

/**
 * Handles multi-turn follow-up prompts ("explain simpler", "give an example",
 * "quiz me", "summarize that", "more details") using conversation history!
 */
export function resolveOfflineFollowUp(
  prompt: string,
  history: Array<{ role: 'user' | 'assistant'; text: string }>
): { answer: string; suggestions: string[] } | null {
  if (!history || history.length === 0) return null;
  const lower = prompt.toLowerCase().trim();

  const isFollowUp =
    /^(explain\s+(that|it|this)?\s*(simpler|simply|again|more|better)|simpler|simplify|eli5|give\s+(me\s+)?(an?\s+)?example|more\s+examples?|tell\s+me\s+more|go\s+deeper|elaborate|continue|quiz\s+me(\s+on\s+(that|this|it))?|test\s+me|summarize\s+(that|this|it)|make\s+flashcards\s+(from|for|of)\s+(that|this|it)|key\s+takeaways|bullet\s+points)\b/.test(
      lower
    );

  if (!isFollowUp) return null;

  const lastAssistant = [...history].reverse().find((h) => h.role === 'assistant')?.text ?? '';
  const lastUser = [...history].reverse().find((h) => h.role === 'user')?.text ?? '';
  if (!lastAssistant) return null;

  const headingMatch = lastAssistant.match(/^#{1,3}\s+(.+)$/m);
  const topicTitle = headingMatch
    ? headingMatch[1].replace(/\s*[—–-]\s*(Offline|Simple|Generated).*$/i, '').trim()
    : lastUser.slice(0, 60) || 'the previous topic';

  const cleanLines = lastAssistant
    .split('\n')
    .map((l) => l.replace(/^[-*•#\d.]+\s*/, '').replace(/\*\*/g, '').trim())
    .filter((l) => l.length >= 24 && !l.startsWith('*Tip:') && !l.startsWith('```'));

  if (/\b(quiz|test\s+me|flashcard)\b/.test(lower)) {
    const qs = cleanLines.slice(0, 3).map((line, i) => {
      const words = line.split(/\s+/);
      const hint = words.slice(0, Math.min(6, words.length)).join(' ');
      return `**Q${i + 1}:** Explain the rule behind *"${hint}..."* in **${topicTitle}**?\n- **Answer:** ${line}`;
    });
    return {
      answer: [
        `### Quick Self-Quiz: ${topicTitle}`,
        ...(qs.length > 0
          ? qs
          : [
              `**Q1:** What is the core principle of **${topicTitle}**?\n- **Answer:** Summarize it in one clear sentence in your own words.`,
              `**Q2:** Where is **${topicTitle}** applied in the real world?\n- **Answer:** Give one concrete everyday or engineering example.`,
            ]),
      ].join('\n\n'),
      suggestions: ['Explain that simpler', 'Summarize that in bullets', 'Give me another example'],
    };
  }

  if (/\b(simpler|simply|simplify|eli5|summarize|bullet|takeaway)\b/.test(lower)) {
    const bullets = cleanLines.slice(0, 3);
    return {
      answer: [
        `### Simplified Takeaways — ${topicTitle}`,
        ...(bullets.length > 0
          ? bullets.map((b) => `- ${b}`)
          : [`- ${lastAssistant.slice(0, 220)}`]),
      ].join('\n'),
      suggestions: ['Quiz me on that', 'Give me a real-world example', 'Tell me more'],
    };
  }

  if (/\b(example|examples)\b/.test(lower)) {
    const matched = matchOfflineKnowledge(`${topicTitle} ${lastUser}`);
    if (matched) {
      return {
        answer: [
          `### Practical Example — ${matched.title}`,
          matched.example,
          '',
          '**How to practice it right now**:',
          `- Pick one variable or constraint from **${matched.title}**, predict what happens when you double it, and verify using the rule above.`,
        ].join('\n'),
        suggestions: ['Quiz me on that', 'Explain that simpler'],
      };
    }
    return {
      answer: [
        `### Worked Example — ${topicTitle}`,
        `To apply **${topicTitle}** in practice:`,
        `1. **Input / Setup**: Start with a concrete small case related to *${topicTitle}*.`,
        `2. **Apply the Core Rule**: ${cleanLines[0] ?? 'Follow the primary step from above.'}`,
        `3. **Verify Output**: Double-check units, edge cases, and whether the result makes intuitive sense.`,
      ].join('\n'),
      suggestions: ['Quiz me on that', 'Summarize that in bullets'],
    };
  }

  // "Tell me more" / "elaborate" / "go deeper"
  return {
    answer: [
      `### Going Deeper on ${topicTitle}`,
      cleanLines[1] ? `- **Core mechanism**: ${cleanLines[1]}` : null,
      cleanLines[2] ? `- **Important nuance**: ${cleanLines[2]}` : null,
      `- **Common pitfall to watch for**: Confusing surface definitions with underlying cause-and-effect—always test your understanding with one concrete example and one counter-example.`,
      `- **Next step**: Ask me to *"Quiz me on that"*, *"Build a study guide document on ${topicTitle}"*, or *"Draw a diagram of ${topicTitle}"*.`,
    ]
      .filter(Boolean)
      .join('\n'),
    suggestions: [`Quiz me on that`, `Create a study guide on ${topicTitle}`, `Draw a diagram of ${topicTitle}`],
  };
}

/**
 * Analyzes an attached text/code/markdown file 100% locally on-device.
 */
export function analyzeOfflineAttachment(
  prompt: string,
  attachmentName: string,
  attachmentText: string
): { answer: string; suggestions: string[] } {
  const cleanText = attachmentText.trim();
  const lines = cleanText.split(/\r?\n/);
  const words = cleanText.split(/\s+/).filter(Boolean);
  const lowerPrompt = prompt.toLowerCase();

  const isCode = /\.(ts|tsx|js|jsx|py|java|cpp|c|cs|go|rs|html|css|sql|json)$/i.test(attachmentName);

  if (isCode) {
    const fnMatches =
      cleanText.match(
        /(?:function\s+[a-zA-Z0-9_]+|const\s+[a-zA-Z0-9_]+\s*=\s*(?:async\s*)?\(|def\s+[a-zA-Z0-9_]+|class\s+[a-zA-Z0-9_]+)/g
      ) ?? [];
    const todos = lines.filter((l) => /TODO|FIXME|BUG/i.test(l)).length;
    const hasAny = /\bany\b/.test(cleanText);
    const hasConsole = /console\.log\(/.test(cleanText);

    return {
      answer: [
        `### Offline Code Analysis — \`${attachmentName}\``,
        `- **Size**: ${lines.length} lines · ${words.length} tokens`,
        `- **Detected Symbols (${fnMatches.length})**: ${
          fnMatches.length > 0
            ? fnMatches.slice(0, 8).map((s) => `\`${s.trim()}\``).join(', ')
            : 'Script / configuration block'
        }`,
        `- **Quick Static Checks**:`,
        `  - TODO / FIXME markers: **${todos}**`,
        hasAny ? '  - Found TypeScript `any` annotations — consider stricter interfaces.' : '  - No loose `any` annotations detected.',
        hasConsole ? '  - Found `console.log` statements — remove or gate before production.' : '  - No stray `console.log` debug lines detected.',
        '',
        '#### File Preview',
        '```',
        lines.slice(0, 14).join('\n'),
        lines.length > 14 ? `\n// ... (${lines.length - 14} more lines)` : '',
        '```',
      ].join('\n'),
      suggestions: ['Summarize this file', 'Find potential bugs in this code', 'Make flashcards from this file'],
    };
  }

  const sentences = cleanText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18);

  if (/\b(flashcard|quiz|questions?)\b/.test(lowerPrompt) && sentences.length > 0) {
    const cards = sentences.slice(0, 5).map((s, idx) => {
      const w = s.split(/\s+/);
      const hint = w.slice(0, Math.min(5, w.length)).join(' ');
      return `${idx + 1}. **Q**: Explain *"${hint}..."* from \`${attachmentName}\`?\n   **A**: ${s}`;
    });
    return {
      answer: [`### Offline Flashcards from \`${attachmentName}\``, ...cards].join('\n\n'),
      suggestions: ['Summarize this document', 'Extract key takeaways'],
    };
  }

  const topPoints = sentences.slice(0, 5);
  return {
    answer: [
      `### Offline Document Summary — \`${attachmentName}\``,
      `- **Length**: ${words.length} words · ${lines.length} lines`,
      '',
      '#### Key Points Extracted',
      ...(topPoints.length > 0
        ? topPoints.map((s) => `- ${s}`)
        : [`- ${cleanText.slice(0, 260)}`]),
    ].join('\n'),
    suggestions: ['Make flashcards from this file', 'Quiz me on this document'],
  };
}

/**
 * Handles comparison prompts like "Compare X vs Y" or "Difference between X and Y".
 */
export function tryOfflineComparison(prompt: string): { answer: string; suggestions: string[] } | null {
  const m = prompt.match(
    /(?:compare|difference\s+between|contrast|vs\.?)\s+([a-z0-9+#\s'-]{2,36}?)\s+(?:vs\.?|versus|and)\s+([a-z0-9+#\s'-]{2,36}?)(?:\?|$|\.|,)/i
  );
  if (!m) return null;

  const left = m[1].trim();
  const right = m[2].trim();
  if (!left || !right || left.toLowerCase() === right.toLowerCase()) return null;

  const leftEntry = matchOfflineKnowledge(left);
  const rightEntry = matchOfflineKnowledge(right);

  const leftDesc = leftEntry ? leftEntry.summary : `Focuses on ${left} principles, workflows, and strengths.`;
  const rightDesc = rightEntry ? rightEntry.summary : `Focuses on ${right} principles, workflows, and strengths.`;
  const leftPt = leftEntry ? leftEntry.keyPoints[0] : `Primary strength in dedicated ${left} scenarios.`;
  const rightPt = rightEntry ? rightEntry.keyPoints[0] : `Primary strength in dedicated ${right} scenarios.`;

  return {
    answer: [
      `### ${left} vs ${right}`,
      '',
      `| Dimension | ${left} | ${right} |`,
      '| :--- | :--- | :--- |',
      `| **Core Focus** | ${leftDesc.replace(/\|/g, '/')} | ${rightDesc.replace(/\|/g, '/')} |`,
      `| **Key Characteristic** | ${leftPt.replace(/\|/g, '/')} | ${rightPt.replace(/\|/g, '/')} |`,
      `| **Best When** | You prioritize ${left}-centric workflows and strengths. | You prioritize ${right}-centric workflows and strengths. |`,
      '',
      '**How to choose**: Start with your primary constraint (speed, accuracy, ease of maintenance, or learning goal) and test both on one small representative example.',
    ].join('\n'),
    suggestions: [`Explain ${left} in detail`, `Explain ${right} in detail`, `Quiz me on ${left} vs ${right}`],
  };
}
