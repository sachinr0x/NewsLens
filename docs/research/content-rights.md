# Content rights decisions

Provider terms reviewed on **29 November 2026**. These are development decisions based on the initial research. Record a rights decision per source and environment before enabling real ingestion.

| Candidate | Foundation disposition | Evidence |
|---|---|---|
| Project-owned demonstration items | Implemented for the private fixture slice. Each item is labeled and uses a fictional source and a local demo destination. | Project brief and [fixture data](../../services/news-pipeline/newslens_pipeline/demo.json) |
| Global Voices text | First external candidate. Review acquisition method and per-item license and exceptions, include author and original link, and confirm AI provider handling before use. | [Republishing guidelines](https://globalvoices.org/about/global-voices-attribution-policy/) |
| PIB, ISRO, NASA | Curated official release candidates. Verify item-level scope, automated access, attribution, and derivative rights. | [PIB](https://www.pib.gov.in/ContentPage.aspx?lang=2&menuid=19&reg=48), [ISRO](https://www.isro.gov.in/Copyright_Policy.html), [NASA RSS](https://www.nasa.gov/rss-feeds/), [NASA usage](https://www.nasa.gov/nasa-brand-center/images-and-media/) |
| NewsAPI and GNews | Defer integration. Review plan restrictions and separate third-party storage, display, and AI rights. | [NewsAPI terms](https://newsapi.org/terms), [GNews terms](https://gnews.io/legal/terms-of-service) |
| Guardian | Defer. Standard Open Platform terms restrict AI and data processing relevant to NewsLens. | [Open Platform terms](https://www.theguardian.com/open-platform/terms-and-conditions) |
| BBC and Indian Express | Defer. Feed access and business use require use-specific review. Indian Express terms restrict automated access and AI summarization. | [BBC published RSS terms](https://downloads.bbc.co.uk/usingthebbc/bbc_terms_of_use_19September2022english.pdf), [Indian Express terms](https://indianexpress.com/terms-and-conditions/) |
| GDELT, AP, and Reuters | Defer. Assess GDELT metadata separately from publisher material. AP and Reuters require a content agreement for the relevant distribution. | [GDELT data](https://gdeltproject.org/data.html), [AP](https://api.ap.org/media/v/docs/Overview.htm), [Reuters](https://www.reutersconnect.com/) |
| AllSides, Ad Fontes, MBFC | Keep sources unrated until acquisition, geographic context, and reuse have been approved. | [AllSides terms](https://www.allsides.com/terms-of-use), [Ad Fontes data licensing](https://adfontesmedia.com/b2b-data-products-and-pricing/), [MBFC license](https://mediabiasfactcheck.com/wp-content/uploads/2024/05/MBFC-API-License.pdf) |

Record terms URL, check date, approved fields, allowed environments, cadence, expiry, permitted storage and display, AI and commercial permissions, and the required attribution. Respect removal and backup restrictions. The guest feed currently uses only the demonstration corpus.
