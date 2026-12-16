# Retention Lessons from Web3, Staked-Wager and Play-to-Earn Games (for VENDETTA)

Research date: 2026-12-16. Scope: what kept or lost players in games where real money is at stake. Sources were found through web search. Several of them are secondary or aggregator pages, and this is flagged where it applies.

## Play-to-earn collapses (Axie Infinity, StepN, Pixels): data, causes, what survivors changed

### Takeaway
P2E games lost 75-95% of their active users within about 6-12 months of peak. The cause was the same each time: token emissions outran sinks, so rewards fell, and players who came only to earn ("mercenary" players) left. The survivors cut emissions, pushed rewards toward skill or PvP play, purged bots, and moved paid value into subscriptions or VIP perks.

### Cited Findings
- Axie: peak above 2.7M DAU in Nov 2021, just under 2.2M by 31 Jan 2022. Sky Mavis put this mainly down to SLP inflation, with about 4x more SLP minted daily than burned through breeding — [The Block](https://www.theblock.co/post/146915/the-decline-of-axie-infinity); [Decrypt](https://decrypt.co/92190/axie-infinity-making-big-changes-to-fix-its-ailing-play-to-earn-nft-economy)
- Axie's Feb 2022 fix removed SLP rewards from adventure mode and daily quests, which cut daily earnings for regular players. Rewards were reweighted toward PvP — [Decrypt](https://decrypt.co/92190/axie-infinity-making-big-changes-to-fix-its-ailing-play-to-earn-nft-economy); [Forkast](https://forkast.news/axie-infinitys-latest-fix-tokenomics-players-arms/)
- Axie DAU was about 926.8K by 9 May 2022, after the Ronin bridge hack in March 2022 damaged trust — [The Block](https://www.theblock.co/post/146915/the-decline-of-axie-infinity)
- Axie monthly players were down about 74% from peak by Oct 2022. SLP fell more than 95%, and about 99.9% from its peak by other reports — [Cointelegraph](https://regional-front.cointelegraph.com/news/axie-infinity-player-count-falls-back-to-jan-2021-levels); [AFK Gaming](https://afkgaming.com/esports/news/axie-infinitys-utility-currency-slp-is-down-an-astonishing-999-from-its-peak). Caveat: these trackers mix DAU and MAU.
- Axie Origins then focused on first-time user experience and retention, and reported "noteworthy retention" from its AXP progression system, which it attributed to game quality rather than earning — [Axie blog, Oct 2023](https://blog.axieinfinity.com/p/october23)
- StepN: MAU peaked at 705,452 in May 2022 and fell to 42,965 in Feb 2023 (-95%, Dune data). GST fell about 99% and GMT about 85% by Oct 2022. Causes cited: tokenomics, the Terra/LUNA contagion in May 2022, and GPS being cut off in mainland China in July 2022 — [AMBCrypto](https://ambcrypto.com/stepn-users-take-a-step-back-from-running-after-airdrop-misery/); [Capital.com](https://capital.com/stepn-gmt-gst-token-price-fall-user-count-down-layoffs); [CryptoSlate](https://cryptoslate.com/is-move-to-earn-dead-stepns-gst-token-tumbles-98-in-2-months/)
- Pixels: Chapter 2 (18 Jun 2024) changed resource generation, land progression and crafting. Daily active wallets fell 69%, which was presumed to be mostly removed bots. Bots later came back, and the team answered with bans and captchas — [BlockchainGamer.biz](https://www.blockchaingamer.biz/news/33087/pixels-chapter-2-release-see-dauws-drop-69-as-bots-get-broken/)
- Pixels moved core features and earning behind a VIP model. VIP reportedly brought in about $2.5M a month (secondary report) — [GamesTx Substack](https://gamestx.substack.com/p/how-pixels-grows-beyond-1-million). The founder reportedly dislikes classic staking because it moves rewards away from gameplay — [Pixels AMA recap 2025](https://pixelspost.substack.com/p/ama-recap-apr-16-2025)
- Sector-wide in 2025: daily active wallets were 5.8M in Q1, 4.8M in Q2 (-17% QoQ) and 4.66M in Q3. About 300 games (about 8% of those listed) went inactive or shut down in Q2. Q2 funding was $73M, down 93% YoY — [DappRadar Q2 2025](https://dappradar.com/blog/state-of-blockchain-gaming-in-q2-2025); [DappRadar Q3 2025](https://dappradar.com/blog/state-of-blockchain-gaming-q3-2025)
- An older, loosely sourced claim says 90% of blockchain games go inactive within 30 days — [Footprint, Mar 2023](https://teletype.in/@footprint/sU96SUgj7L9)

### Inferences
- VENDETTA's PvP stakes are zero-sum, with no token minting, so the main P2E death spiral (emissions with no sinks) does not apply. The risk shifts to whether the wagers stay fair and whether there are enough opponents.
- Avoid a farmable "earn" token. If rewards exist, make them cosmetic or progression-based. The Axie AXP result and the Pixels VIP model point that way.
- Expect bots and multi-account farming wherever rewards are free (free-to-play quests, referral bonuses). Budget for detection from day one.
- A visible security failure (the Ronin hack) speeds up exits. For VENDETTA, escrow and settlement safety are a retention feature.

### Gaps
- No reliable D1/D7/D30 retention curves for Axie or StepN were found. The Game7/Naavik 2024 report may have them, but they were not confirmed.
- No hard data was found on the share of "mercenary" versus "gamer" players.

## Skill-based wagering (Skillz, esports 1v1, chess-for-stakes): retention, empty queues, new-player farming, free-to-paid

### Takeaway
Real-money skill platforms have small paying bases that swing a lot. Their central trust issue is whether opponents are real people. Bots used to fill empty queues have produced lawsuits and class actions. Newcomers are protected with Elo-style matching and faster calibration.

### Cited Findings
- Skillz paying MAU: 179K in FY2023, 118K in FY2024 (about -34%), and 110K in Q4 2024 (-19.7% YoY) — [Skillz 8-K FY24 Q4](https://www.sec.gov/Archives/edgar/data/1801661/000180166125000005/ex991_fy24q4-8xkxearningsr.htm). Total MAU was 0.8M in 2024, down from 1.0M (-22%) — [Skillz 10-K FY2024](https://www.sec.gov/Archives/edgar/data/1801661/000180166125000050/sklz-20241231.htm)
- That works out to roughly 1 in 7 MAU paying in 2024 (118K/0.8M; my own calculation, and the two figures use different definitions)
- Paying MAU recovered to 146K in Q2 2025 (+20% YoY), then fell from 155K in Q3 to 141K in Q4 2025 when one large developer left the platform. Dependence on a few titles is a source of churn risk — [Skillz 8-K Q2 2025](https://www.sec.gov/Archives/edgar/data/1801661/000180166125000019/ex991_fy25q2-8xkxearningsr.htm); [Q4 2025 call transcript](https://www.fool.com/earnings/call-transcripts/2026/05/19/skillz-sklz-q4-2025-earnings-transcript/)
- Bots as the empty-queue fix, and the legal fallout: Skillz sued Papaya Gaming for marketing games as "fair" and "skill-based" while using bots. The court granted Skillz summary judgment on Papaya's counterclaims in Nov 2025, and Skillz sought up to $700M at trial in 2026. Class actions have been filed against AviaGames and Voodoo. Skillz itself faces class claims alleging misrepresentations about bots and the evenness of its matchmaking — [Skillz 10-K FY2025](https://www.sec.gov/Archives/edgar/data/1801661/000180166126000020/sklz-20251231.htm); [Bloomberg Law](https://news.bloomberglaw.com/litigation/skillz-seeks-700-million-at-trial-for-papayas-gaming-bots); [Skillz 10-K FY2023](https://www.sec.gov/Archives/edgar/data/1801661/000180166124000100/sklz-20231231.htm)
- Skillz has used Elo-based ratings to match players of similar skill for fair tournaments, and tied that matching to engagement (2013 paper) — [ACM/Springer](https://www.springerprofessional.de/doi/10.1145/2583008.2583028)
- Overwatch 2 found new players' win rates skewed low. Blizzard lowered starting ratings and sped up rating changes for players winning above 50% — [Blizzard](https://blizz.ly/3FMNX2O)
- 1v1 wager platforms: Players' Lounge named matching users of similar skill as the core problem. Konvoy notes that smaller titles lack enough competitive players to sustain wagering businesses — [TechCrunch](https://techcrunch.com/?p=1606539); [Konvoy Q2 2025](https://www.konvoy.vc/content/betting-on-yourself)

### Inferences
- For VENDETTA, a house-backed AI opponent is a legitimate empty-queue fix only if it is clearly labelled. Passing AI off as a human is the exact conduct being litigated in Skillz v. Papaya and the class actions. Always show "vs AI (house)" against "vs human".
- Protecting new players: give them a provisional rating, wallet-age or match-count brackets, and low stake caps for their first N matches, and calibrate quickly. That keeps veteran "sharks" from farming new wallets.
- Free practice against the AI, then low-stakes AI matches, then PvP is the natural path to paid play. No hard free-to-paid conversion data was found, so treat the funnel as unproven.

### Gaps
- No public data was found on Skillz's free-to-paid conversion or new-player win rates.
- No retention data was found for chess-for-stakes sites or for GamerSaloon or Esports Entertainment.

## On-chain, Solana and MagicBlock PvP games: engagement data and features that worked

### Takeaway
MagicBlock-ecosystem games are early, mostly hackathon or launchpad-stage products with no public retention data. The closest example to VENDETTA is Supersize, a real-time, fully on-chain game where players stake SOL or tokens to enter.

### Cited Findings
- Supersize runs on MagicBlock Ephemeral Rollups. Players stake SOL, BONK or liquid staking tokens, the stake becomes their in-game mass, and they can exit to withdraw. It won the gaming track of the Colosseum Radar hackathon and joined the Helius Startup Launchpad (Feb 2025) as the first real-time fully on-chain game on Solana mainnet — [Solana Compass](https://solanacompass.com/projects/supersize); [Blockworks](https://blockworks.co/news/lightspeed-newsletter-a16z-solana-gaming) (aggregator sources)
- MagicBlock delegation sessions reportedly cost 0.003 SOL, paid by the app rather than the user — [Solana Compass](https://solanacompass.com/projects/supersize) (secondary source; check against MagicBlock docs)
- Solana Blitz v6: 41 mobile apps were built in one weekend. Hunch, a stake-and-climb game, ran its moves on an ER with MagicBlock VRF. BlitzMine used on-chain VRF. Lana Roads, an ER-based game, placed 5th in Solana Breakout — [Solana Compass](https://solanacompass.com/news/magicblock-solana-blitz-v6-41-mobile-apps-three-winners-one-weekend); [Solana](https://solana.com/news/solana-breakout-winners)
- MagicBlock raised $7.5M (a16z-backed) to power on-chain games, and open-sourced its ephemeral validator — [crypto.news](https://crypto.news/magicblock-raises-7-5m-to-power-on-chain-games-on-solana/); [Blockworks](https://blockworks.co/news/solana-gaming-startup-open-sources-validator)
- Selected top Web3 games have reported high D7 retention, for example Apeiron at 79.3% on 86,987 DAU (Footprint-based). This is a cherry-picked set of top performers — [ChainCatcher](https://www.chaincatcher.com/en/article/2128977)

### Inferences
- The stake-to-enter pattern with instant cash-out (Supersize) and app-paid session fees fit VENDETTA directly: no gas friction for each move, and a clear exit.
- Verifiable fairness (VRF for any randomness, settlement on-chain) is something MagicBlock games market as trust-building. A public, verifiable match record could serve as an on-chain achievement or leaderboard source.

### Gaps
- No DAU or retention figures were found for Supersize or any other MagicBlock game. No evidence was found on which leaderboard, season or achievement formats work in on-chain PvP specifically.

## Social and sharing hooks (clips, referrals, prize-pool tournaments)

### Takeaway
Evidence is thin. Pixels' growth came with heavy bot farming of incentives, which means referral and free rewards need anti-sybil design.

### Cited Findings
- After Chapter 2, 69% of Pixels' daily wallets disappeared, presumed bots. Reward-driven acquisition draws farmers — [BlockchainGamer.biz](https://www.blockchaingamer.biz/news/33087/pixels-chapter-2-release-see-dauws-drop-69-as-bots-get-broken/)
- Pixels' taskboard updates reworked reward delivery as a core engagement loop — [NFT Plazas](https://nftplazas.com/pixels-taskboard-updates/)

### Inferences
- Pay referral rewards on the referee's settled stakes (a share of the fee), not on sign-up. This resists sybil farming.

### Gaps
- No sourced data was found on clip-sharing or tournament prize pools and their effect on retention in crypto wager games.

## Responsible play and regulation (stake caps, cool-downs, self-exclusion)

### Takeaway
In the US, cash skill games are legal state by state, and several states block them. Self-exclusion is near-universal in regulated gambling. Deposit limits are usually set by operators rather than required by law.

### Cited Findings
- Most US states allow cash skill contests where skill predominates. Some, such as Delaware and Louisiana, are stricter. One unverified blog lists Skillz-restricted states as AR, CT, DE, LA and SD, plus ME and IN for card games — [Medium/Luxodd](https://medium.com/@luxodd/betting-on-pac-man-are-cash-prize-skill-games-legal-in-your-state-a59fac80489a); [Beem](https://trybeem.com/blog/are-real-money-gaming-apps-legal/)
- No US state makes deposit limits mandatory (NCPG/Vixio 2024). All 38 jurisdictions with legal betting require self-exclusion programs — [NCPG](https://ncpgambling.org/wp-content/uploads/2024/09/NCPG_Vixio-U.S.-States-Online-Sports-Betting-Regulations.pdf); [AGA](https://www.americangaming.org/resources/responsible-gaming-regulations-and-statutes-guide/)
- Example operator caps: Massachusetts $1,000/month and Tennessee $2,500/month on one paid-contest app. Paid-entry self-exclusion is offered — [Splash Sports help](https://intercom.help/splashsports-helpcenter/en/articles/11394472)
- Real-reward competitive platforms face regional legal restrictions — [Konvoy](https://www.konvoy.vc/content/betting-on-yourself)

### Inferences
- A house-backed AI with SOL stakes looks closer to house-banked gambling than peer-to-peer skill contests, which raises regulatory risk. Consider geofencing, default stake caps, loss-streak cool-downs and self-exclusion tied to the wallet. These also build trust, which helps retention.

### Gaps
- No crypto-specific regulator guidance on on-chain skill wagering was found. No data was found on whether responsible-play features change retention.

## The empty-lobby problem and fixes

### Takeaway
Too few players (liquidity) is the defining failure mode for small wager titles. Bots fill queues but are a legal and trust liability when undisclosed. Disclosed AI, invite codes and scheduled sessions are the safer options, though no quantitative data on them was found.

### Cited Findings
- Smaller titles lack enough competitive players to sustain wagering businesses — [Konvoy Q2 2025](https://www.konvoy.vc/content/betting-on-yourself)
- Undisclosed bots led to the Skillz v. Papaya litigation (up to $700M sought) and to class actions against AviaGames, Voodoo and Skillz — [Skillz 10-K FY2025](https://www.sec.gov/Archives/edgar/data/1801661/000180166126000020/sklz-20251231.htm); [Bloomberg Law](https://news.bloomberglaw.com/litigation/skillz-seeks-700-million-at-trial-for-papayas-gaming-bots)
- About 300 Web3 games went dark in one quarter (Q2 2025) — [DappRadar](https://dappradar.com/blog/state-of-blockchain-gaming-in-q2-2025)

### Inferences
- VENDETTA's labelled house AI is a strong fallback if its odds and difficulty are transparent. Pair it with: invite-code duels (private rooms), scheduled "fight night" windows to concentrate players, and asynchronous challenges with escrowed stakes waiting for an opponent.

### Gaps
- No sourced numbers were found on queue times, match-abandonment or the conversion effect of AI fallback in any wager game.
