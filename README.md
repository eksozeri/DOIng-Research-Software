# DOIng-Research-Software 2.0

This web application is a static, browser-based tool for finding software mentions within research paper PDFs, and then getting its metadata from Crossref. It is aimed to assist researchers and librarians to add or correct research software submissions to knowledge management systems, such as Elsevier's Pure, or the [Research Software Directory](https://research-software-directory.org/). By making it easier to add records of research software, we aim at increasing its [recognition and rewards](https://recognitionrewards.nl/).

By default, it checks for "github.com/" query in the PDF that you upload and returns 100 words before and after. You can change the query as you wish (e.g. "gitlab.utwente.nl/").

With this tool, you can easily review the context where the research software repository link (e.g. "github") is referenced within the text, and then match the repository with the DOI of the traditional text-based publication.

You can start using it on this project's GitHub Page:
https://eksozeri.github.io/DOIng-Research-Software/ 

## You can also run it locally

Download the repository in your laptop. Open `index.html` in a browser with an internet connection. 

[PDF.js](https://github.com/mozilla/pdf.js/) is loaded from [cdnjs](https://cdnjs.com/) to read the PDF; the selected document is processed in the browser and is not uploaded.

The [Crossref Rest API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/tips-for-using-the-crossref-rest-api/) is a publicly available service to get metadata of publications, the results are displayed on your browser page in an orderly fashion.

## You can fork, modify and publish on your GitHub Pages

This project is published with an MIT license, so you can simply re-use it, modify it for your project, and re-publish it.

1. Fork it on GitHub directly, or push the downloaded (and modified) files to your own GitHub repository.
2. In the repository settings, open **Pages** and select the branch and folder containing `index.html`.
3. Open the published Pages URL. The app is static and needs no server or build step.

## Limitations

The app uses [PDF.js](https://github.com/mozilla/pdf.js/) for in-browser PDF text extraction. Scanned PDFs without selectable text are not OCR-processed, therefore cannot be reviewed with this method.

## Credits

The PDF search workflow is inspired by [PURE_fulltext_analysis](https://github.com/ubvu/PURE_fulltext_analysis), developed by Meron Vermaas from VU University Amsterdam and Ewan Cahen from eScience Centre, which searches full-text research papers in PURE (Elsevier) system for keywords and repository links. This original work uses Python to run in a local machine, while this project is web-based. Since GitHub Pages can’t run Python as a backend (without a server); this app follows its search workflow using PDF.js in the browser instead.

Another work inspired by the same idea aims at bringing this method to any person or institute to implement the workflow, especially when those institutions do not have access to the PDFs:
Plomp, E., Andrea, N., Cahen, E. & Martinez, C. (2025). TNW-Tracking. Zenodo. https://doi.org/10.5281/zenodo.15756279 . Retrieved from: https://github.com/EstherPlomp/TNW-Tracking 

This work is developed as part of the Netherlands eScience Center's Research Software Sustainability Fellowship Program (RSSF 2026), and by University of Twente.

Parts of this app is developed in Microsoft Visual Studio with the help of CoPilot Fusion agent for code development and testing.
