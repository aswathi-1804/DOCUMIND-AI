import crypto from 'node:crypto';
import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { CONFIG } from '../config.ts';
import { getDb } from '../database/db.ts';
import { resolveConfinedPath } from '../safety/validators.ts';

async function writePdfFile(
  filePath: string,
  title: string,
  reportType: string,
  summary: string,
  sections: Array<{ heading: string; body: string }>
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 54, size: 'A4' });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.fontSize(9).fillColor('#475569').text(`DOCUMIND AGENT  |  ${reportType.toUpperCase()} REPORT`, { align: 'left' });
    doc.moveDown(0.5);
    doc.fontSize(20).fillColor('#0F172A').text(title);
    doc.moveDown(0.3);
    doc.fontSize(9).fillColor('#64748B').text(`Generated on ${new Date().toUTCString()}`);
    doc.moveDown(1);

    doc.fontSize(12).fillColor('#1E293B').text('Executive Summary', { underline: true });
    doc.moveDown(0.3);
    doc.fontSize(10.5).fillColor('#334155').text(summary, { lineGap: 3 });
    doc.moveDown(1);

    for (const sec of sections) {
      doc.fontSize(13).fillColor('#0F172A').text(sec.heading);
      doc.moveDown(0.3);
      doc.fontSize(10.5).fillColor('#334155').text(sec.body, { lineGap: 3 });
      doc.moveDown(0.9);
    }

    doc.end();
    stream.on('finish', () => resolve());
    stream.on('error', (err) => reject(err));
  });
}

async function writeDocxFile(
  filePath: string,
  title: string,
  reportType: string,
  summary: string,
  sections: Array<{ heading: string; body: string }>
): Promise<void> {
  const children: Paragraph[] = [
    new Paragraph({
      children: [
        new TextRun({
          text: `DocuMind Agent · ${reportType.toUpperCase()} Report`,
          size: 18,
          color: '475569',
        }),
      ],
    }),
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Generated ${new Date().toUTCString()}`,
          size: 18,
          color: '64748B',
        }),
      ],
    }),
    new Paragraph({ text: '' }),
    new Paragraph({
      text: 'Executive Summary',
      heading: HeadingLevel.HEADING_1,
    }),
    new Paragraph({ text: summary }),
    new Paragraph({ text: '' }),
  ];

  for (const sec of sections) {
    children.push(
      new Paragraph({
        text: sec.heading,
        heading: HeadingLevel.HEADING_1,
      })
    );
    for (const line of sec.body.split('\n')) {
      children.push(new Paragraph({ text: line }));
    }
    children.push(new Paragraph({ text: '' }));
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });
  const buf = await Packer.toBuffer(doc);
  fs.writeFileSync(filePath, buf);
}

export async function executeReportGenerator(
  userId: string,
  taskId: string | null,
  args: {
    title: string;
    report_type?: 'comparison' | 'summary' | 'research' | 'executive';
    summary: string;
    sections: Array<{ heading: string; body: string }>;
    source_doc_ids?: string[];
    export_formats?: Array<'pdf' | 'docx'>;
  }
): Promise<{
  report_id: string;
  title: string;
  report_type: string;
  files: Array<{ format: string; file_name: string; download_url: string }>;
  content_markdown: string;
}> {
  const db = getDb();
  fs.mkdirSync(CONFIG.reportsDir, { recursive: true });

  const reportType = args.report_type || 'research';
  const formats = args.export_formats?.length ? args.export_formats : (['pdf', 'docx'] as const);
  const slug = args.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 48) || 'documind_report';

  const markdownParts = [
    `# ${args.title}`,
    `**Report Type:** ${reportType}  |  **Generated:** ${new Date().toISOString()}`,
    '',
    '## Executive Summary',
    args.summary,
    '',
    ...args.sections.flatMap((s) => [`## ${s.heading}`, s.body, '']),
  ];
  const contentMarkdown = markdownParts.join('\n');

  const files: Array<{ format: string; file_name: string; download_url: string }> = [];
  const createdRecords: string[] = [];

  for (const fmt of formats) {
    const reportId = `rep_${crypto.randomUUID().slice(0, 12)}`;
    const fileName = `${slug}_${reportId}.${fmt}`;
    const filePath = resolveConfinedPath(CONFIG.reportsDir, fileName);

    if (fmt === 'pdf') {
      await writePdfFile(filePath, args.title, reportType, args.summary, args.sections);
    } else {
      await writeDocxFile(filePath, args.title, reportType, args.summary, args.sections);
    }

    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO generated_reports (id, user_id, task_id, title, report_type, format, summary, content_markdown, file_path, file_name, source_doc_ids, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      reportId,
      userId,
      taskId,
      args.title,
      reportType,
      fmt,
      args.summary,
      contentMarkdown,
      filePath,
      fileName,
      JSON.stringify(args.source_doc_ids ?? []),
      now
    );

    createdRecords.push(reportId);
    files.push({
      format: fmt,
      file_name: fileName,
      download_url: `/api/reports/${reportId}/download`,
    });
  }

  return {
    report_id: createdRecords[0],
    title: args.title,
    report_type: reportType,
    files,
    content_markdown: contentMarkdown,
  };
}
