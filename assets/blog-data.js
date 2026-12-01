/* Artikel blog TENSORA — dipakai oleh blog.html dan blog-post.html.
   Tambah artikel baru: salin satu objek, beri slug unik. Urutan = terbaru dulu. */
window.TENSORA_POSTS = [
{
  slug: "introducing-tensora", title: "Introducing Tensora: the onchain GPU cloud on Hyperliquid",
  tag: "Product", date: "2026-11-28", read: 4, author: "Tensora Team", featured: true,
  excerpt: "One balance, every GPU, and outputs priced one at a time. Here is what Tensora is, who it is for, and what ships today.",
  body: `
<p>AI work runs on GPUs, but renting one still feels like opening a bank account. You create an account, add a card, pick a region, commit to a plan, and hope you remember to shut everything down. Agents have it worse: they cannot fill in a sign-up form at all.</p>
<p><strong>Tensora</strong> is our answer. It is a GPU cloud where your wallet is your account and every second of compute is paid onchain. It is built on Elysium and settles on Hyperliquid.</p>
<h2>Two products, one balance</h2>
<p><strong>Models</strong> sells finished outputs from ready models: images, video clips, voice files, and 3D assets. Each output has its own price. You send a prompt, receive the file, and pay for that one file.</p>
<p><strong>GPU rental</strong> gives you a whole NVIDIA GPU, from an RTX 2000 Ada to a B300, as an instance with SSH and Jupyter. The meter runs per second and stops when you stop.</p>
<p>Both draw from the same balance of Tensora credits. One credit covers $1 of listed prices, and during launch a credit costs 0.70 USDC, so everything is 30% off.</p>
<h2>Made for agents, too</h2>
<p>Every feature in the dashboard is also an API call. Agents can connect over MCP, or skip accounts entirely and pay each request with x402. You give each agent its own budget and a switch that stops it, and only you can change either.</p>
<h2>Trust you can check</h2>
<p>Every output and rental gets a signed receipt. Each hour, receipts are sealed into a Merkle root posted to Hyperliquid, so anyone can verify that a charge matches what ran. Burns, buybacks, and Earn payouts are all listed with their transactions in Analytics.</p>
<h2>What is live today</h2>
<ul><li>Fourteen ready models across image, video, voice, and 3D.</li><li>28 GPUs billed per second, with automatic routing and refunds if a GPU fails to start.</li><li>Payments in USDC, HYPE, kHYPE, UBTC, and $TSRA.</li><li>A REST API, an MCP server, and x402 per request.</li></ul>
<p>Connect a wallet, top up a few credits, and make your first output. We would love to hear what you build.</p>`
},
{
  slug: "why-elysium", title: "Why we built on Elysium",
  tag: "Engineering", date: "2026-11-21", read: 4, author: "Engineering",
  excerpt: "Per-second billing needs a chain that can keep up. Elysium gives us HyperEVM compatibility, fast blocks, and HYPE as gas.",
  body: `
<p>Most of what Tensora does happens in tiny increments. A rental is charged every second. An agent may pay for hundreds of outputs in a minute. Receipts are sealed every hour. A slow or expensive chain would turn each of those into a cost that is larger than the thing being paid for.</p>
<h2>What we needed</h2>
<ul><li><strong>Fast confirmation</strong>, so credits appear before a user has time to wonder.</li><li><strong>Cheap execution</strong>, so posting receipts and settling x402 payments costs a fraction of a cent.</li><li><strong>Native access to Hyperliquid liquidity</strong>, so HYPE, kHYPE, and UBTC can be swapped to USDC inside the same transaction.</li><li><strong>EVM tooling</strong>, so we can use audited contracts and the wallets people already have.</li></ul>
<h2>Why Elysium fits</h2>
<p>Elysium is a high-throughput chain that settles to Hyperliquid. It is EVM compatible, uses HYPE for gas, and produces blocks fast enough that a payment feels instant. Because it sits next to the Hyperliquid core, reading prices and moving assets does not require a slow bridge hop.</p>
<p>That lets us keep the credits contract, the receipts registry, and the Serverless registry onchain without making users pay for the privilege. A rental that costs $0.17 an hour should not carry a $0.50 fee to start.</p>
<h2>What stays on Hyperliquid</h2>
<p>Settlement, the $TSRA token, the hourly receipt roots, and Earn payouts live on Hyperliquid itself. That keeps the public record in one place that explorers, wallets, and analysts already index.</p>
<h2>Trade-offs we accept</h2>
<p>Elysium is young. Its data availability layer starts with a small operator set, and we treat that as a trust assumption, not a footnote. Our contracts are written so that funds can always be withdrawn to Hyperliquid, and we will publish audits before any limit is raised.</p>
<p>We think the trade is worth it: compute paid by the second, verified onchain, at a cost nobody notices.</p>`
},
{
  slug: "x402-agents", title: "How x402 lets agents pay for compute",
  tag: "Agents", date: "2026-11-14", read: 5, author: "Developer Relations",
  excerpt: "No account, no API key, no gas. An agent signs one authorization and gets its output in the same request.",
  body: `
<p>Agents are good at calling APIs and bad at signing up for them. Every account, key, and billing page is a step a human has to do on their behalf. x402 removes those steps for Tensora.</p>
<h2>The idea</h2>
<p>HTTP has had a status code for payments since the nineties: <code class="i">402 Payment Required</code>. x402 finally gives it a job. When a client calls a paid endpoint without paying, the server replies 402 with the price. The client signs a payment for exactly that amount and tries again.</p>
<h2>The flow on Tensora</h2>
<ol><li>The agent calls <code class="i">POST /v1/outputs</code> with no credentials.</li><li>Tensora answers 402 with the price in USDC, the network, and the address to pay.</li><li>The agent signs one USDC authorization and repeats the call with an <code class="i">X-PAYMENT</code> header.</li><li>Tensora settles the payment on Hyperliquid and returns the output in the same response.</li></ol>
<p>The agent never holds an API key that can leak, and it never pays gas: the authorization is settled by Tensora.</p>
<h2>Why per request matters</h2>
<p>Prepaid balances are great for people. For agents, they are a liability: a bug can drain a balance in minutes. With x402, every request carries its own price and its own signature, so the most an agent can spend is what it explicitly signs.</p>
<h2>Budgets still apply</h2>
<p>If you prefer credits, you can connect an agent over MCP or the API with a key instead. Each agent then gets its own balance, a daily spend cap, and a kill switch. Only the wallet that owns the agent can change them.</p>
<h2>Try it</h2>
<p>The Docs include a full example. Any x402 client library works, and our MCP server speaks x402 out of the box. Point your agent at Tensora and let it buy its own GPUs.</p>`
},
{
  slug: "per-second-billing", title: "Per-second GPU billing, explained",
  tag: "Product", date: "2026-11-07", read: 4, author: "Tensora Team",
  excerpt: "Hourly billing rounds your work up. Per-second billing charges for what ran. Here is how the meter works.",
  body: `
<p>Most clouds bill GPUs by the hour, or by the minute with an hour minimum. Run a job for 61 minutes and you pay for two hours. On Tensora, you pay for 61 minutes, down to the second.</p>
<h2>How the meter runs</h2>
<p>Each GPU has a single hourly rate. When your instance starts, we divide that rate by 3,600 and charge it every second from your credits. An H100 SXM at $2.79 an hour costs about $0.000776 a second. Stop the instance and the meter stops in the same second.</p>
<h2>What counts as running</h2>
<ul><li><strong>Starting:</strong> not billed. If a GPU fails to start, you are moved to another one or refunded.</li><li><strong>Running:</strong> billed per second.</li><li><strong>Idle:</strong> billed until the idle stop triggers. The default window is 30 minutes and you can shorten it.</li><li><strong>Stopped:</strong> not billed. The disk is wiped, so save your work first.</li></ul>
<h2>Balances are truncated</h2>
<p>Fractions of a cent add up. We always truncate balances and never round them up, so the number you see is never more than what you actually have.</p>
<h2>Proof, not promises</h2>
<p>Every rental produces a receipt with its start time, end time, GPU, and cost. Receipts are sealed into an hourly Merkle root on Hyperliquid. If you want to check a charge, you can verify the receipt yourself in the browser.</p>
<h2>An example</h2>
<p>You fine-tune a small model on an RTX 4090 for 47 minutes and 12 seconds. At $0.62 an hour, that is 2,832 seconds × $0.000172 ≈ $0.49, paid with about 0.49 credits. No rounding, no minimum, no surprise.</p>`
},
{
  slug: "burns-and-earn", title: "Hourly burns and Earn: how $TSRA connects to usage",
  tag: "Token", date: "2026-10-31", read: 5, author: "Tensora Team",
  excerpt: "Credits bought with $TSRA are burned as they are used, and holders receive HYPE through Earn. Both are public.",
  body: `
<p>$TSRA is tied to real usage in two ways: credits paid with $TSRA are burned as they are spent, and holders receive HYPE through Earn. Here is how each works.</p>
<h2>Paying with $TSRA</h2>
<p>When you buy credits with $TSRA, a credit still costs the same 0.70 USDC. The amount of $TSRA is set by the lower of its spot price and its 30-minute average, in the block of your payment. Using the lower of the two protects the system from short price spikes.</p>
<h2>The hourly burn</h2>
<p>Credits bought with $TSRA are spent before any others. At minute 15 of every UTC hour, the credits contract sends the $TSRA behind credits used in the previous period to the dead address. An output counts ten minutes after it is made, and a rental counts once it ends, so refunds can settle first.</p>
<p>Every burn is listed in Analytics with its amount, the price at the time, and its transaction.</p>
<h2>Earn</h2>
<p>Earn sends HYPE to every wallet that holds $TSRA, split by how much each wallet holds at the snapshot. Top-ups are funded from protocol revenue. There is nothing to stake and nothing to claim: HYPE arrives in your wallet directly.</p>
<p>Contracts, liquidity pools, and the dead address are excluded so that payouts reach people, not plumbing.</p>
<h2>Free outputs for holders</h2>
<p>A wallet holding 1,000 $TSRA also gets 50 images and 2 videos free every UTC day in the Playground.</p>
<h2>What this is not</h2>
<p>None of this is a promise of returns. Burns depend on how many credits are paid in $TSRA, and Earn depends on revenue. Both can go down. We publish every number so you can judge for yourself.</p>`
},
{
  slug: "serverless", title: "Running your own model on Tensora Serverless",
  tag: "Engineering", date: "2026-10-24", read: 4, author: "Engineering",
  excerpt: "Bring a Hugging Face model or a container. GPUs start with requests, stop when they end, and an idle model costs nothing.",
  body: `
<p>Ready models cover a lot, but sometimes you need your own: a fine-tuned checkpoint, a custom pipeline, or a model nobody hosts yet. Serverless puts it behind one endpoint without a GPU running all day.</p>
<h2>How it works</h2>
<ol><li>Create an endpoint with a Hugging Face model ID or a container image.</li><li>Pick a GPU and set minimum and maximum workers. Minimum zero means the endpoint sleeps when idle.</li><li>Call the endpoint over HTTPS with your API key, or let an agent pay per call with x402.</li></ol>
<p>When a request arrives and no worker is warm, Tensora starts one. When requests stop, workers shut down after a short grace period. You pay per second of worker time, from your credits.</p>
<h2>Cold starts</h2>
<p>A sleeping endpoint takes time to wake, depending on the model size. If latency matters, keep one worker warm. If cost matters more, let it scale to zero. You can change this at any time without redeploying.</p>
<h2>Receipts for every call</h2>
<p>Each request gets an onchain receipt, just like outputs and rentals. That makes Serverless a good fit for agents that resell inference: they can prove what ran and what it cost.</p>
<h2>Good first projects</h2>
<ul><li>A LoRA-tuned image model for a brand style.</li><li>A speech model in a language the catalog does not cover.</li><li>A private embedding model for retrieval.</li></ul>
<p>Open Serverless in the dashboard to create your first endpoint. The Docs walk through each field.</p>`
}
];
