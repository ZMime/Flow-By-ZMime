# Published page budgets
Target mobile Lighthouse 95+, zero blocking time and layout shift, LCP ≤1.5 s, FCP ≤1 s, field INP ≤100 ms, TTFB ≤200 ms on a nearby warm edge, initial JS ≤10 KB and total transfer ≤200 KB. Measure median of three cold browser runs per starter with default Lighthouse mobile throttling. Record Chrome version, geography, cache and content. Field metrics need consented traffic. These targets exclude the editor and depend on images, scripts, network and device.

## Local lab run on 30725a9

Lighthouse CI 0.18.0 with Lighthouse 13.9.0, HeadlessChrome 159, default mobile simulation, three local HTTP runs per compiler-generated starter. Each column is the median for that metric. No images, external resources or scripts were added. These measurements exclude Worker execution, Cloudflare transport and real users.

|Starter|Performance|FCP|LCP|CLS|TBT|
|---|---:|---:|---:|---:|---:|
|Blank|100|603 ms|603 ms|0|11.5 ms|
|Journal|100|607 ms|607 ms|0|3.5 ms|
|Studio|100|604 ms|604 ms|0|45 ms|

**The zero blocking time budget failed.** Reproductions varied. An earlier isolated run recorded 0 ms for Blank and Studio and 3.5 ms for Journal. Switching the new Journal template from Georgia to the default serif did not resolve that variance. The test pages have no scripts. Lighthouse reported unattributed long tasks, so there is no verified cause. Keep the assertion and investigate on controlled hardware before production. No field INP or edge TTFB conclusion is possible from these runs.

## Local lab run on 347dfde

The same Lighthouse CI settings and Chrome version passed all configured assertions on nine static starter runs. Each row shows the median of three local runs.

|Starter|Performance|FCP|LCP|CLS|TBT|
|---|---:|---:|---:|---:|---:|
|Blank|100|602 ms|602 ms|0|0 ms|
|Journal|100|602 ms|602 ms|0|0 ms|
|Studio|100|601 ms|601 ms|0|0 ms|

One Blank run measured 41 ms blocking time and one Studio run measured 11 ms. All other runs measured zero. The median passed the unchanged budget. These lab results remain variable and provide no deployed edge or field measurements.

## Measurement on 650cb0b

Two rounds with unchanged CI assertions and identical files scored 100 on each starter. Each round measured three simulated mobile loads per page. Neither round passed the zero median blocking time requirement on Studio. Blank and Journal passed on median. Each row gives independent metric medians. These runs used local static HTML with no interactions or scripts, no Worker and no live network.

|Starter|Round|Performance|FCP|LCP|CLS|TBT|
|---|---|---:|---:|---:|---:|---:|
|Blank|1|100|607 ms|607 ms|0|0 ms|
|Journal|1|100|602 ms|602 ms|0|0 ms|
|Studio|1|100|601 ms|601 ms|0|2.5 ms|
|Blank|2|100|602 ms|602 ms|0|0 ms|
|Journal|2|100|609 ms|609 ms|0|0 ms|
|Studio|2|100|603 ms|603 ms|0|13.5 ms|

Studio was 1,859 bytes. Its blocking times were 54, 2.5 and 0 ms in the first round and 35, 13.5 and 0 ms in the second. Most long tasks were unattributed. A local score does not establish deployed performance.

An exploratory change using the default sans-serif family on new Studio pages measured a 36 ms median. The change was discarded. The underlying cause is still unresolved. Keep the assertion and repeat on controlled hardware.

## Measurement on 0f97183

The three script and transfer checks passed. The nine local Lighthouse mobile simulations produced the following metric medians on static compiler output.

|Starter|Performance|FCP|LCP|CLS|TBT|
|---|---:|---:|---:|---:|---:|
|Blank|100|602 ms|602 ms|0|10.5 ms|
|Journal|100|602 ms|602 ms|0|0 ms|
|Studio|100|601 ms|601 ms|0|4.5 ms|

Blank and Studio failed the zero median blocking time assertion. Each starter had at least one run with zero blocking time. Lighthouse marked the long tasks unattributable. The cause remains unresolved. No thresholds changed.

## Measurement on 34aa635

All three static transfer checks and all configured Lighthouse assertions passed on the unchanged thresholds. Nine local mobile simulations produced these medians.

|Starter|Performance|FCP|LCP|CLS|TBT|
|---|---:|---:|---:|---:|---:|
|Blank|100|602 ms|602 ms|0|0 ms|
|Journal|100|625 ms|625 ms|0|0 ms|
|Studio|100|602 ms|602 ms|0|0 ms|

One Blank run reached 28.5 ms blocking time and one Journal run reached 20 ms. The other seven measured zero. The variation seen in earlier measurements persists. These static checks do not measure deployed edge or field performance.

## Measurement on e273c06

Lighthouse 13.9.0, HeadlessChrome 159, default simulated mobile settings, localhost static HTTP server. Three cold loads per generated starter. These are per-metric medians across 39 runs. All 13 generated pages passed the script-free and HTML byte checks.

|Starter|Performance|FCP (ms)|LCP (ms)|CLS|TBT (ms)|
|---|---:|---:|---:|---:|---:|
|agency|100|602.75|602.75|0|0|
|blank|100|601.53|601.53|0|0|
|blog|100|601.76|601.76|0|0|
|business|100|601.15|601.15|0|0|
|journal|100|601.76|601.76|0|2.5|
|local|100|601.21|601.21|0|9|
|news|100|601.11|601.11|0|10|
|portfolio|100|601.2|601.2|0|0|
|product|100|601.41|601.41|0|42|
|saas|100|601.99|601.99|0|11|
|services|100|601.6|601.6|0|0|
|soon|100|601.58|601.58|0|8|
|studio|100|601.54|601.54|0|1|

The strict zero blocking time assertion failed on seven starters. The 3,042-byte Product page had two long tasks of 92 and 95 ms categorized as unattributable, and a third run with zero blocking time. The test gives no specific application script to remove. Scores do not measure Worker latency or real user experience. The zero threshold remains in place.

## Local mobile run on 67e2e94

Three runs per starter, 39 measurements in total. Every starter scored 100 median performance with zero median layout shift. Median FCP and LCP ranged from 601 to 624 ms. The zero total blocking time assertion failed on three starters.

| Starter | HTML bytes | Median blocking time | Observed range |
|---|---:|---:|---:|
| Journal | 1,818 | 31 ms | 0–34 ms |
| Portfolio | 2,915 | 5.5 ms | 0–12 ms |
| Soon | 2,933 | 2.5 ms | 0–35 ms |

The other ten starters had zero median blocking time. The three affected starters contained no scripts and each had one zero result. The long task audit identified all six nonzero runs as unattributable. Other local validation ran during part of the collection. These results do not establish a cause or field performance. The assertion remains at zero.

## Local starter measurements at af492e9

All 13 static fixtures passed byte and script checks. Three Lighthouse loads per starter produced 39 reports. Every median performance score was 100, with zero median layout shift. Median FCP and LCP were 601–602 ms. Five starters missed the zero median total blocking time requirement.

| Starter | HTML bytes | Median blocking time | Observed range |
|---|---:|---:|---:|
| Blank | 1,048 | 10 ms | 3–14.5 ms |
| Business | 2,985 | 6 ms | 0–13 ms |
| Journal | 1,818 | 7 ms | 0–44 ms |
| Product | 3,042 | 7.5 ms | 0–11.5 ms |
| SaaS | 3,016 | 1.5 ms | 0–47 ms |

The browser integration suite and local upgrade rehearsal finished before collection. Lighthouse labeled every long task associated with positive blocking time as unattributable. This includes all three loads of the script-free Blank page. The cause remains unresolved. The zero threshold is unchanged. The separate GitHub Verify workflow does not run Lighthouse.

## Local lab run on 918cecd

The local Lighthouse CI suite produced 39 reports with Lighthouse 13.9.0 and HeadlessChrome 159. Three cold mobile runs per starter used the compiler fixtures on localhost. Every median performance score was 100 and every median layout shift was zero. Eight starters exceeded the strict zero blocking time target, so the assertion step failed. No script requests appeared in the network reports. Lighthouse listed 31 long tasks, variously unattributed or associated with a local HTML document. These data do not identify a single cause. No thresholds were changed.

|Starter|Performance|FCP (ms)|LCP (ms)|CLS|TBT (ms)|
|---|---:|---:|---:|---:|---:|
|agency|100|651.28|651.28|0|0|
|blank|100|603.23|603.23|0|5|
|blog|100|602.57|602.57|0|0|
|business|100|631.66|631.66|0|8.5|
|journal|100|614.2|614.2|0|14.5|
|local|100|602.22|602.22|0|0|
|news|100|601.34|601.34|0|0.5|
|portfolio|100|601.15|601.15|0|13|
|product|100|601.36|601.36|0|13|
|saas|100|601.38|601.38|0|0|
|services|100|601.27|601.27|0|51|
|soon|100|601.12|601.12|0|37|
|studio|100|600.89|600.89|0|0|

## Static release review

Workspace policy defaults to a 200,000-byte advisory limit. The estimate counts UTF-8 HTML including inline CSS and structured data, unique referenced PNGs including mobile variants and icons, unique WebP or AVIF alternatives, local fonts and full clips. Generated archive HTML also participates in the peak. It is a conservative estimate for typical transfer and cannot predict cache hits or compressed sizes.

Diagnostics flag more than 30,000 bytes of CSS, 10,000 bytes of inline executable JavaScript or 800 generated elements. They also identify blocking stylesheets and scripts, external scripts, third-party origins and media missing intrinsic dimensions. The compiler scans only its own constrained output. It does not fetch external URLs. Only the combined page budget can be enforced through this policy.

## Performance Guard lab run

Lighthouse 13.9.0 and HeadlessChrome 159 ran three cold, simulated mobile loads per generated starter on localhost. All 13 median scores were 100 in each of performance, accessibility and SEO. Median FCP and LCP ranged from 601 to 602 ms rounded to the nearest millisecond. Every median CLS was zero. Five starters failed the 0 ms median TBT requirement.

| Starter | Median TBT |
| --- | ---: |
| Blank | 3.5 ms |
| News | 6 ms |
| Portfolio | 9.5 ms |
| Soon | 3.5 ms |
| Studio | 4.5 ms |

The other eight medians were zero. Across the 39 network reports there were no script requests. The 18 long tasks reported on runs with positive TBT were all unattributed. The source remains unresolved. No thresholds were changed. Field latency and interaction metrics require separate testing.

### Protected forms and infrastructure pass

All 13 deterministic starter files matched the prior run byte for byte. Across 39 isolated localhost loads there were no script requests. Every starter had median performance, accessibility and SEO scores of 100, zero median layout shift and median first and largest contentful paint between 601 and 602 ms. The Lighthouse CI command failed the zero median total blocking time assertion on seven templates.

| Starter | Median TBT |
| --- | ---: |
| Agency | 1.5 ms |
| Blank | 11 ms |
| Business | 32 ms |
| Journal | 4.5 ms |
| Portfolio | 15 ms |
| Services | 8 ms |
| Soon | 10.5 ms |

The other six medians were zero. The preceding run of these same files missed this threshold on Blank, Portfolio and Services. The source of variation remains unresolved. No thresholds changed. The separate Turnstile widget page is outside the static starter measurements.

## Preparing optional static assets locally

With Node 24 and the locked development dependencies, use a new output filename for each command. These commands leave the release and live site unchanged.

- `pnpm font:subset Original.woff2 Sample.txt New.woff2` uses [subset-font](https://github.com/papandreou/subset-font) locally. Only use trusted fonts licensed for modification and web distribution. Use one WOFF2 file up to 4 MB, with a declared expanded size up to 8 MB. Supply representative UTF-8 text up to 2 MB with up to 16,000 distinct characters, or substitute a public Flow ZIP for the text file. ZIP sampling reads HTML text and selected accessibility attributes. Include translations, user-entered characters and dynamic content in a text sample when needed. Check shaping, missing glyphs and fallback rendering before using the result. Output must fit 170 KB.
- `pnpm compress:static Flow.zip New.zip` prepares smaller Brotli and gzip variants of text assets alongside the originals. Use an unmodified stored Flow static ZIP up to 32 MB and 2,048 entries. Configure a compatible static host to select the correct file, retain its original media type and send the corresponding `Content-Encoding` plus `Vary: Accept-Encoding`. Keep the original response available for identity encoding. Check transferred bytes on that host separately.
