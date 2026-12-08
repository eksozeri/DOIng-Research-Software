(() => {
  const form = document.getElementById('search-form');
  const fileInput = document.getElementById('pdf-file');
  const dropZone = document.getElementById('drop-zone');
  const fileName = document.getElementById('file-name');
  const queryInput = document.getElementById('search-query');
  const searchButton = document.getElementById('search-button');
  const status = document.getElementById('status');
  const results = document.getElementById('results');

  if (!form || !fileInput || !dropZone || !fileName || !queryInput || !searchButton || !status || !results) {
    return;
  }

  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  function setStatus(message, kind) {
    status.textContent = message;
    status.className = kind ? `status ${kind}` : 'status';
  }

  function showSelectedFile(file) {
    if (!file) {
      fileName.innerHTML = 'Drop a PDF here or <span>browse files</span>';
      dropZone.classList.remove('has-file');
      return;
    }

    fileName.textContent = file.name;
    dropZone.classList.add('has-file');
    setStatus('', '');
    results.replaceChildren();
  }

  function isPdf(file) {
    return file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (file && !isPdf(file)) {
      fileInput.value = '';
      showSelectedFile(null);
      setStatus('Choose a PDF file to continue.', 'error');
      return;
    }
    showSelectedFile(file);
  });

  dropZone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      fileInput.click();
    }
  });

  dropZone.addEventListener('dragover', (event) => {
    event.preventDefault();
    dropZone.classList.add('is-dragging');
  });

  dropZone.addEventListener('dragleave', (event) => {
    if (!dropZone.contains(event.relatedTarget)) {
      dropZone.classList.remove('is-dragging');
    }
  });

  dropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    dropZone.classList.remove('is-dragging');
    const file = event.dataTransfer && event.dataTransfer.files[0];
    if (!file) return;
    if (!isPdf(file)) {
      setStatus('Choose a PDF file to continue.', 'error');
      return;
    }

    const transfer = new DataTransfer();
    transfer.items.add(file);
    fileInput.files = transfer.files;
    showSelectedFile(file);
  });

  function pageTextFromItems(items) {
    let text = '';
    let previous = null;

    for (const item of items) {
      if (!item.str) continue;

      const transform = item.transform || [0, 0, 0, 0, 0, 0];
      const x = transform[4];
      const y = transform[5];
      const fontSize = Math.hypot(transform[0], transform[1]) || item.height || 10;

      if (previous) {
        const lineThreshold = Math.max(previous.fontSize, fontSize) * 0.45;
        const sameLine = Math.abs(y - previous.y) <= lineThreshold;
        if (!sameLine) {
          text += '\n';
        } else if (item.hasEOL) {
          text += '\n';
        } else if (x - previous.endX > Math.max(previous.fontSize, fontSize) * 0.2) {
          text += ' ';
        }
      }

      text += item.str;
      if (item.hasEOL) text += '\n';
      previous = {
        x,
        y,
        endX: x + (item.width || 0),
        fontSize
      };
    }

    return text.replace(/[ \t]+\n/g, '\n').trim();
  }

  async function extractPdfText(file) {
    if (!window.pdfjsLib) {
      throw new Error('The PDF reader could not be loaded. Check your internet connection and try again.');
    }

    const data = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data }).promise;
    const pages = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      setStatus(`Reading page ${pageNumber} of ${pdf.numPages}…`, 'working');
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(pageTextFromItems(content.items));
    }

    return { text: pages.join('\n\n'), pageStarts: getPageStarts(pages), pageCount: pdf.numPages };
  }

  function getPageStarts(pages) {
    const starts = [];
    let offset = 0;
    pages.forEach((page, index) => {
      starts.push(offset);
      offset += page.length + (index < pages.length - 1 ? 2 : 0);
    });
    return starts;
  }

  function findMatches(text, query) {
    const source = text.toLocaleLowerCase();
    const needle = query.toLocaleLowerCase();
    const matches = [];
    let fromIndex = 0;

    while (fromIndex <= source.length - needle.length) {
      const index = source.indexOf(needle, fromIndex);
      if (index === -1) break;
      matches.push({ start: index, end: index + needle.length });
      fromIndex = index + Math.max(needle.length, 1);
    }
    return matches;
  }

  function getWordTokens(text) {
    const tokens = [];
    const expression = /\S+/g;
    let match;
    while ((match = expression.exec(text)) !== null) {
      tokens.push({ start: match.index, end: match.index + match[0].length });
    }
    return tokens;
  }

  function pageForOffset(offset, pageStarts) {
    let pageIndex = 0;
    for (let index = 1; index < pageStarts.length; index += 1) {
      if (pageStarts[index] > offset) break;
      pageIndex = index;
    }
    return pageIndex + 1;
  }

  function buildExcerpt(text, match, tokens) {
    const firstToken = tokens.findIndex((token) => token.end > match.start);
    let lastToken = firstToken;
    while (lastToken + 1 < tokens.length && tokens[lastToken + 1].start < match.end) {
      lastToken += 1;
    }

    const firstContextToken = Math.max(0, firstToken - 100);
    const lastContextToken = Math.min(tokens.length - 1, lastToken + 100);
    const start = tokens[firstContextToken].start;
    const end = tokens[lastContextToken].end;

    return {
      start,
      end,
      matchStart: match.start,
      matchEnd: match.end,
      beforeOmitted: firstContextToken > 0,
      afterOmitted: lastContextToken < tokens.length - 1
    };
  }

  function appendExcerpt(container, text, excerpt) {
    if (excerpt.beforeOmitted) container.append(document.createTextNode('… '));
    container.append(document.createTextNode(text.slice(excerpt.start, excerpt.matchStart)));

    const mark = document.createElement('mark');
    mark.textContent = text.slice(excerpt.matchStart, excerpt.matchEnd);
    container.append(mark);

    container.append(document.createTextNode(text.slice(excerpt.matchEnd, excerpt.end)));
    if (excerpt.afterOmitted) container.append(document.createTextNode(' …'));
  }

  function renderResults(text, matches, pageStarts) {
    results.replaceChildren();

    if (!matches.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = '<span class="empty-icon" aria-hidden="true">⌕</span><h3>No mentions found</h3><p>We couldn’t find that exact text in the PDF. Try another search term or check whether the PDF contains selectable text.</p>';
      results.append(empty);
      return;
    }

    const heading = document.createElement('div');
    heading.className = 'results-heading';
    const count = document.createElement('h3');
    count.textContent = `${matches.length} ${matches.length === 1 ? 'mention' : 'mentions'} found`;
    const detail = document.createElement('span');
    detail.textContent = '100 words of context on each side';
    heading.append(count, detail);
    results.append(heading);

    const tokens = getWordTokens(text);
    const list = document.createElement('ol');
    list.className = 'result-list';

    matches.forEach((match) => {
      const excerpt = buildExcerpt(text, match, tokens);
      const item = document.createElement('li');
      item.className = 'result-card';
      const meta = document.createElement('div');
      meta.className = 'result-meta';
      const page = document.createElement('span');
      page.className = 'page-label';
      page.textContent = `PAGE ${pageForOffset(match.start, pageStarts)}`;
      const marker = document.createElement('span');
      marker.className = 'match-marker';
      marker.textContent = 'MATCH';
      meta.append(page, marker);

      const snippet = document.createElement('p');
      snippet.className = 'result-excerpt';
      appendExcerpt(snippet, text, excerpt);
      item.append(meta, snippet);
      list.append(item);
    });

    results.append(list);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const file = fileInput.files && fileInput.files[0];
    const query = queryInput.value.trim();

    results.replaceChildren();
    if (!file || !isPdf(file)) {
      setStatus('Add a PDF before starting your search.', 'error');
      return;
    }
    if (!query) {
      setStatus('Enter a search term to find in the PDF.', 'error');
      queryInput.focus();
      return;
    }

    searchButton.disabled = true;
    searchButton.classList.add('is-loading');
    setStatus('Preparing your PDF…', 'working');
    try {
      const documentText = await extractPdfText(file);
      const matches = findMatches(documentText.text, query);
      renderResults(documentText.text, matches, documentText.pageStarts);

      if (!documentText.text.trim()) {
        setStatus('No selectable text was found. This may be a scanned PDF; OCR is not supported.', 'error');
      } else {
        setStatus(
          matches.length
            ? `Search complete — ${matches.length} ${matches.length === 1 ? 'match' : 'matches'} across ${documentText.pageCount} pages.`
            : `Search complete — no matches across ${documentText.pageCount} pages.`,
          matches.length ? 'success' : 'working'
        );
      }
    } catch (error) {
      console.error('Unable to search PDF:', error);
      setStatus(error && error.name === 'PasswordException'
        ? 'This PDF is password-protected and cannot be read.'
        : `We couldn’t read this PDF. ${error && error.message ? error.message : 'Please try another file.'}`, 'error');
    } finally {
      searchButton.disabled = false;
      searchButton.classList.remove('is-loading');
    }
  });

  const doiForm = document.getElementById('doi-form');
  const doiInput = document.getElementById('doi-input');
  const doiButton = document.getElementById('doi-button');
  const doiStatus = document.getElementById('doi-status');
  const doiResults = document.getElementById('doi-results');

  if (doiForm && doiInput && doiButton && doiStatus && doiResults) {
    let activeDoiRequest = null;
    const unavailable = 'Not available in Crossref';

    function setDoiStatus(message, kind) {
      doiStatus.textContent = message;
      doiStatus.className = kind ? `status ${kind}` : 'status';
    }

    function normalizeDoi(value) {
      let doi = value.trim().replace(/^doi:\s*/i, '');

      if (/^(https?:\/\/)?(dx\.)?doi\.org\//i.test(doi)) {
        const url = new URL(doi.includes('://') ? doi : `https://${doi}`);
        doi = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
      }

      doi = doi.replace(/^\/+/, '');
      if (!/^10\.\d{4,9}\/\S+$/i.test(doi)) {
        throw new Error('Enter a valid DOI, such as 10.1038/s41586-020-2649-2.');
      }
      return doi;
    }

    function addMetadataRow(tableBody, label, value) {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = label;
      const cell = document.createElement('td');

      if (value instanceof Node) {
        cell.append(value);
      } else if (value) {
        cell.textContent = value;
      } else {
        const missing = document.createElement('span');
        missing.className = 'metadata-empty';
        missing.textContent = unavailable;
        cell.append(missing);
      }

      row.append(heading, cell);
      tableBody.append(row);
    }

    function createMetadataTable() {
      const table = document.createElement('table');
      table.className = 'metadata-table';
      const caption = document.createElement('caption');
      caption.className = 'visually-hidden';
      caption.textContent = 'Crossref publication metadata';
      const body = document.createElement('tbody');
      table.append(caption, body);
      return { table, body };
    }

    function authorName(author) {
      if (!author || typeof author !== 'object') return '';
      if (typeof author.name === 'string' && author.name.trim()) {
        return author.name.trim();
      }
      return [author.given, author.family]
        .filter((part) => typeof part === 'string' && part.trim())
        .join(' ');
    }

    function authorAffiliations(author) {
      if (!Array.isArray(author.affiliation)) return '';
      return author.affiliation
        .map((affiliation) => typeof affiliation === 'string' ? affiliation : affiliation && affiliation.name)
        .filter((name) => typeof name === 'string' && name.trim())
        .join('; ');
    }

    function renderAuthors(authors) {
      if (!Array.isArray(authors) || authors.length === 0) return null;

      const list = document.createElement('div');
      list.className = 'metadata-authors';
      authors.forEach((sourceAuthor) => {
        const author = sourceAuthor && typeof sourceAuthor === 'object' ? sourceAuthor : {};
        const entry = document.createElement('div');
        entry.className = 'metadata-author';

        const name = document.createElement('p');
        name.className = 'author-name';
        name.textContent = authorName(author) || unavailable;
        entry.append(name);

        const affiliation = document.createElement('p');
        affiliation.className = 'author-detail';
        const affiliationValue = authorAffiliations(author);
        affiliation.textContent = `Affiliation: ${affiliationValue || unavailable}`;
        entry.append(affiliation);

        const orcid = typeof author.ORCID === 'string' ? author.ORCID.trim() : '';
        const orcidDetail = document.createElement('p');
        orcidDetail.className = 'author-detail';
        orcidDetail.append(document.createTextNode('ORCID: '));
        if (/^https:\/\/orcid\.org\/\d{4}-\d{4}-\d{4}-[\dX]{4}$/i.test(orcid)) {
          const link = document.createElement('a');
          link.href = orcid;
          link.target = '_blank';
          link.rel = 'noreferrer';
          link.textContent = orcid.replace(/^https:\/\/orcid\.org\//i, '');
          orcidDetail.append(link);
        } else {
          orcidDetail.append(document.createTextNode(orcid || unavailable));
        }
        entry.append(orcidDetail);
        list.append(entry);
      });

      return list;
    }

    function publicationYear(metadata) {
      const dateFields = ['published', 'published-print', 'published-online', 'issued'];
      for (const field of dateFields) {
        const dateParts = metadata[field] && metadata[field]['date-parts'];
        const year = Array.isArray(dateParts) && Array.isArray(dateParts[0]) ? dateParts[0][0] : null;
        if (year !== undefined && year !== null) return String(year);
      }
      return '';
    }

    function cleanAbstract(value) {
      if (typeof value !== 'string' || !value.trim()) return '';
      const parsed = new DOMParser().parseFromString(value, 'text/html');
      return (parsed.body.textContent || value).replace(/\s+/g, ' ').trim();
    }

    function isReferenceField(field) {
      return /reference/i.test(field);
    }

    function humanizeField(field) {
      if (field.toUpperCase() === 'ORCID') return 'ORCID';
      return field
        .replace(/[-_]+/g, ' ')
        .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
    }

    function formatMetadataValue(value, depth) {
      if (depth > 4 || value === null || value === undefined) return '';
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        return String(value);
      }
      if (Array.isArray(value)) {
        return value.map((item) => formatMetadataValue(item, depth + 1)).filter(Boolean).join('; ');
      }
      if (typeof value === 'object') {
        return Object.entries(value)
          .filter(([key]) => !isReferenceField(key))
          .map(([key, item]) => {
            const formatted = formatMetadataValue(item, depth + 1);
            return formatted ? `${humanizeField(key)}: ${formatted}` : '';
          })
          .filter(Boolean)
          .join('; ');
      }
      return '';
    }

    function renderDoiMetadata(metadata) {
      doiResults.replaceChildren();

      const card = document.createElement('div');
      card.className = 'metadata-card';
      const mainTable = createMetadataTable();
      addMetadataRow(mainTable.body, 'Authors', renderAuthors(metadata.author));
      addMetadataRow(mainTable.body, 'Year of publication', publicationYear(metadata));
      addMetadataRow(
        mainTable.body,
        'Title',
        Array.isArray(metadata.title) ? metadata.title.join('; ') : metadata.title
      );
      addMetadataRow(mainTable.body, 'Abstract', cleanAbstract(metadata.abstract));

      const doi = typeof metadata.DOI === 'string' ? metadata.DOI : '';
      let doiLink = null;
      if (doi) {
        doiLink = document.createElement('a');
        doiLink.className = 'doi-link';
        doiLink.href = `https://doi.org/${encodeURIComponent(doi)}`;
        doiLink.target = '_blank';
        doiLink.rel = 'noreferrer';
        doiLink.textContent = doi;
      }
      addMetadataRow(mainTable.body, 'DOI', doiLink);
      card.append(mainTable.table);

      const priorityFields = new Set(['author', 'title', 'abstract', 'doi']);
      const otherFields = Object.keys(metadata)
        .filter((field) => !priorityFields.has(field.toLowerCase()) && !isReferenceField(field))
        .sort((left, right) => left.localeCompare(right));

      if (otherFields.length > 0) {
        const details = document.createElement('details');
        details.className = 'metadata-more';
        const summary = document.createElement('summary');
        summary.textContent = `Other metadata (${otherFields.length} fields)`;
        details.append(summary);

        const otherTable = createMetadataTable();
        otherFields.forEach((field) => {
          const formatted = formatMetadataValue(metadata[field], 0);
          addMetadataRow(otherTable.body, humanizeField(field), formatted);
        });
        details.append(otherTable.table);
        card.append(details);
      }

      doiResults.append(card);
    }

    doiForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      doiResults.replaceChildren();

      let doi;
      try {
        doi = normalizeDoi(doiInput.value);
      } catch (error) {
        setDoiStatus(error.message, 'error');
        doiInput.focus();
        return;
      }

      if (activeDoiRequest) activeDoiRequest.abort();
      const controller = new AbortController();
      activeDoiRequest = controller;
      doiButton.disabled = true;
      doiButton.classList.add('is-loading');
      setDoiStatus('Looking up publication in Crossref…', 'working');

      try {
        const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
          headers: { Accept: 'application/json' },
          signal: controller.signal
        });

        if (response.status === 404) {
          throw new Error('No publication was found for this DOI in Crossref.');
        }
        if (response.status === 429) {
          throw new Error('Crossref is receiving too many requests. Please wait a moment and try again.');
        }
        if (!response.ok) {
          throw new Error(`Crossref could not complete the lookup (HTTP ${response.status}). Please try again.`);
        }

        const payload = await response.json();
        if (!payload || !payload.message || typeof payload.message !== 'object') {
          throw new Error('Crossref returned an unexpected response. Please try again later.');
        }

        renderDoiMetadata(payload.message);
        setDoiStatus('Publication metadata loaded from Crossref.', 'success');
      } catch (error) {
        if (error.name === 'AbortError') return;
        console.error('Unable to retrieve Crossref metadata:', error);
        setDoiStatus(
          error instanceof TypeError
            ? 'Could not connect to Crossref. Check your internet connection and try again.'
            : error.message || 'Unable to retrieve publication metadata.',
          'error'
        );
      } finally {
        if (activeDoiRequest === controller) {
          activeDoiRequest = null;
          doiButton.disabled = false;
          doiButton.classList.remove('is-loading');
        }
      }
    });
  }
})();
