/* Artikel blog TENSORA — dipakai oleh blog.html dan blog-post.html.
   Tambah artikel baru: salin satu objek, beri slug unik. Urutan = terbaru dulu.
   Aturan: tulis hanya hal yang benar-benar sudah berjalan, atau tandai jelas sebagai rencana. */
window.TENSORA_POSTS = [
{
  slug: "introducing-tensora", title: "Introducing Tensora: the onchain GPU cloud on Hyperliquid",
  tag: "Product", date: "2026-12-02", read: 4, author: "Tensora Team", featured: true,
  excerpt: "One balance for AI outputs, whole GPUs and serverless models, paid from your wallet. Here is what Tensora is, who it is for, and exactly what works today.",
  body: `
<p>AI work runs on GPUs, but renting one still feels like opening a bank account. You create an account, add a card, pick a region, commit to a plan, and hope you remember to shut everything down. Agents have it worse: they cannot fill in a sign-up form at all.</p>
<p><strong>Tensora</strong> is our answer: a GPU cloud where your wallet is your account. You top up on Elysium, a Hyperliquid L2, and spend one balance of credits on compute. We launched on December 2, 2026, so this post is also an honest list of what works and what does not yet.</p>
<h2>Three ways to use compute, one balance</h2>
<p><strong>Outputs</strong> are finished files from ready models: images, video clips, voice files and 3D assets, made through fal.ai. Each output has its own price. Credits are held while the model works and charged only when the file is ready.</p>
<p><strong>GPU rental</strong> gives you a whole NVIDIA GPU with SSH and Jupyter, through Runpod. The meter runs per second and stops when you stop, when the GPU goes idle, or when your credits run out.</p>
<p><strong>Serverless</strong> runs your own model behind one endpoint, either a Hugging Face model on the vLLM worker or your own worker image. Workers scale to zero, and you pay for each job's execution seconds.</p>
<p>All three draw from the same balance. One credit covers $1 of listed prices, and during launch a credit costs 0.70 USDC, so everything is 30% off.</p>
<h2>Made for agents, too</h2>
<p>Everything in the dashboard is also an API call. Agents can use an API key with its own daily and total budget and a kill switch, connect over MCP, or pay for a single output with x402.</p>
<h2>What works today</h2>
<ul><li>Sign in with your wallet, and top up with USDC or HYPE on Elysium.</li><li>Outputs, GPU rental and Serverless, each turned on as soon as its provider key is connected on the server.</li><li>A receipt for every charge and deposit, sealed every hour into a Merkle root you can verify.</li><li>A REST API, an MCP server and x402 pay-per-request.</li></ul>
<h2>What is not live yet</h2>
<ul><li>The $TSRA token has not launched. Paying with it, burns and Earn are planned for after launch.</li><li>kHYPE and UBTC payments, and posting receipt roots onchain, are next on the <a href="roadmap.html">roadmap</a>.</li></ul>
<p>Connect a wallet, top up a few credits, and try it. We would love to hear what you build.</p>`
},
{
  slug: "why-elysium", title: "Why we built on Elysium",
  tag: "Engineering", date: "2026-12-02", read: 4, author: "Engineering",
  excerpt: "Deposits happen on Elysium, a Hyperliquid L2. Here is why, and what that means for your wallet.",
  body: `
<p>Tensora needs a place where people and agents can move value cheaply and quickly, close to where the HYPE community already is. We chose <strong>Elysium</strong>, a Hyperliquid L2 built by Kinetiq.</p>
<h2>What Elysium is</h2>
<p>Elysium is an EVM chain (chain id 99901) that settles to HyperEVM and uses <strong>HYPE</strong> as its gas token. Any EVM wallet such as MetaMask or Rabby can use it, and Tensora asks your wallet to add and switch to it when you top up.</p>
<h2>Why it fits</h2>
<ul><li><strong>HYPE is native.</strong> Because HYPE is the gas token, paying with HYPE is a plain transfer from your wallet, with nothing to approve.</li><li><strong>USDC is available.</strong> USDC on Elysium lets you top up with a stable amount.</li><li><strong>Close to Hyperliquid.</strong> We price HYPE deposits with the Hyperliquid mid price, the same market most HYPE holders already watch.</li></ul>
<h2>How deposits are checked</h2>
<p>When you send USDC or HYPE to the treasury, the server reads the transaction from Elysium: it must succeed, come from your signed-in wallet, go to the treasury, have three confirmations, and not have been used before. Only then are credits added. For HYPE, the price used is saved with the deposit so you can see exactly how your credits were calculated.</p>
<h2>What is not onchain</h2>
<p>We want to be precise. Your credit balance is kept in Tensora's ledger, not in a smart contract. Receipts are sealed into hourly Merkle roots that the API publishes; posting those roots to a contract on Elysium is next on the roadmap.</p>`
},
{
  slug: "x402-agents", title: "How x402 lets agents pay for compute",
  tag: "Agents", date: "2026-12-02", read: 5, author: "Developer Relations",
  excerpt: "An agent can pay for one output with a single USDC signature, without an account or API key. Here is how the flow works on Tensora.",
  body: `
<p>Most APIs assume a human set up an account first. That breaks for agents that need to buy one thing, once, from a service they have never used. <a href="https://www.x402.org/" target="_blank" rel="noopener">x402</a> fixes that by bringing the old HTTP status code 402 Payment Required back to life.</p>
<h2>The flow</h2>
<ol><li>The agent calls <code>POST /v1/x402/outputs</code> with a model and a prompt, and no credentials.</li><li>Tensora answers <strong>402</strong> with a <code>PAYMENT-REQUIRED</code> header: the price in USDC, the network, and where to pay.</li><li>The agent signs a USDC authorization for exactly that amount and repeats the request with the signed payment.</li><li>Tensora verifies and settles the payment through an x402 facilitator, starts the output, and returns its id.</li></ol>
<h2>Where it settles</h2>
<p>x402 payments use USDC on HyperEVM, because that USDC supports the signed transfer authorizations (EIP-3009) the standard "exact" scheme relies on. Top-ups for your normal balance happen on Elysium instead.</p>
<h2>Safety</h2>
<ul><li>Each signed authorization can be used once; replays are refused.</li><li>The price is fixed in the 402 answer, so the agent knows the cost before signing.</li><li>x402 is only switched on when the operator has configured a facilitator. Without one, the endpoint answers 503 instead of pretending.</li></ul>
<h2>When to use an API key instead</h2>
<p>For an agent that will make many requests, an API key with a daily and total budget is simpler: it spends from your credits and you can stop it with one switch. x402 is best for one-off purchases by agents that do not have an account.</p>`
},
{
  slug: "per-second-billing", title: "Per-second GPU billing, explained",
  tag: "Product", date: "2026-12-02", read: 4, author: "Tensora Team",
  excerpt: "How a rental is metered, what stops the meter, and why you pay nothing for a GPU that never starts.",
  body: `
<p>When you rent a GPU on Tensora, you pay for the seconds it runs and nothing else. Here is exactly how that works.</p>
<h2>The rate</h2>
<p>Each GPU's hourly rate comes live from the provider and is shown in credits before you rent. The per-second rate is that hourly rate divided by 3,600. While an instance runs, the seconds since the last charge are billed every minute, and each charge gets a receipt.</p>
<h2>What stops the meter</h2>
<ul><li><strong>You stop it.</strong> Billing stops at once.</li><li><strong>It goes idle.</strong> An instance with almost no GPU activity for 30 minutes stops on its own.</li><li><strong>Your credits run out.</strong> The instance stops instead of running up a debt. Balances can never go below zero.</li><li><strong>An agent hits its budget.</strong> Instances started with an API key stop when that key's daily or total cap is reached.</li></ul>
<h2>When it never starts</h2>
<p>Sometimes a GPU is not available or a pod fails to boot. If an instance has not started within 10 minutes, it is terminated and you are not charged for it.</p>
<h2>Before you start</h2>
<p>Your balance needs to cover about 10 minutes at the GPU's rate to start an instance. Add your SSH public key first, and keep important data outside the instance: its disk is wiped when the rental ends.</p>`
},
{
  slug: "token-plans", title: "Where $TSRA fits, and what is not live yet",
  tag: "Token", date: "2026-12-02", read: 4, author: "Tensora Team",
  excerpt: "$TSRA has not launched. Here is what we plan to connect it to, and the rules we will follow before any of it goes live.",
  body: `
<p>We get asked about $TSRA a lot, so here is a straight answer: <strong>$TSRA has not launched, and no contract address has been published.</strong> Any address you see elsewhere is not ours. When it launches, the address will appear on entertensora.com and in the docs.</p>
<h2>What works without the token</h2>
<p>Everything you need to use Tensora works today without $TSRA: top up with USDC or HYPE, make outputs, rent GPUs, run Serverless endpoints, and use the API, MCP and x402.</p>
<h2>What we plan to connect it to</h2>
<ul><li><strong>Pay with $TSRA.</strong> Buy credits with the token.</li><li><strong>Burns.</strong> Burn the tokens behind credits that have been used, on a published schedule.</li><li><strong>Earn.</strong> Share HYPE with holders, split by holdings.</li><li><strong>Free daily outputs</strong> for holders in the Playground.</li></ul>
<p>These are plans, not promises of value. None of them is live, and the server keeps every token feature switched off until the contract address is set.</p>
<h2>Our rules before anything goes live</h2>
<ul><li>Exact amounts, schedules and addresses are published in the docs and changelog first.</li><li>Every burn or payout will be listed with its transaction.</li><li>Contracts that hold funds are reviewed before launch.</li></ul>
<p>Holding a token is risky and $TSRA is not an investment product. Use Tensora for its compute, and judge the token on what is actually shipped.</p>`
},
{
  slug: "serverless", title: "Running your own model on Tensora Serverless",
  tag: "Engineering", date: "2026-12-02", read: 4, author: "Engineering",
  excerpt: "Deploy a Hugging Face model or your own worker image, let it scale to zero, and pay per execution second.",
  body: `
<p>Outputs cover common models, and a full GPU covers everything else. Serverless sits in between: your own model, behind one endpoint, that only runs when there is work.</p>
<h2>Two ways to deploy</h2>
<ul><li><strong>A Hugging Face model.</strong> Give a repo id such as <code>Qwen/Qwen2.5-0.5B-Instruct</code>. It is served with Runpod's official vLLM worker, which accepts OpenAI-style chat messages.</li><li><strong>Your own worker image.</strong> Any public container that runs a Runpod queue worker.</li></ul>
<p>You pick a GPU pool and up to three workers. The minimum is always zero workers, so an endpoint with no traffic costs nothing.</p>
<h2>Calling it</h2>
<p>Send a job with your API key to <code>/v1/serverless/{id}/run</code> and poll <code>/v1/serverless/jobs/{job}</code>, or use <code>/runsync</code> to wait for the answer in one request. Finished jobs show their execution time, their charge and a receipt.</p>
<h2>How it is billed</h2>
<p>You pay for each job's execution seconds, rounded up, at the pool's rate shown before you deploy. That rate includes a margin for the cold starts and idle seconds the provider also bills. Your balance needs to cover about one minute to submit a job, and agent budgets apply.</p>
<h2>Good to know</h2>
<ul><li>The first job on a new model can take several minutes while the weights download.</li><li>Serverless needs the GPU provider to be connected on the server; if it is not, the page says so and nothing is deployed.</li></ul>
<p>Open Serverless in the dashboard to create your first endpoint.</p>`
}
];
