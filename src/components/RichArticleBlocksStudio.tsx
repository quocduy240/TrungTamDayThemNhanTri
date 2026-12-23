import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Blocks,
  Braces,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  FolderOpen,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Plus,
  Quote,
  Redo2,
  Save,
  Search,
  Sparkles,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, uploadBrandGalleryImage } from '../lib/api';
import {
  ACTIVITY_PRESET_GALLERY,
  ACTIVITY_TOPIC_FILTERS,
  autoSelectContextualImageForArticle,
  type ActivityImageTopic,
} from '../lib/activityImageGallery';
import {
  getBrandPillarSpec,
  getCrossInsertConfigForArticle,
  pillarIdToSet,
  resolveArticleCoverDisplayUrl,
  splitArticleHtmlForInlineImage,
} from '../lib/brandGalleryConfig';
import { processAndWatermarkBrandImage } from '../lib/brandWatermarkCanvas';
import {
  REUSABLE_BLOCK_CATEGORY_LABELS,
  ensureDefaultReusableBlocks,
  sanitizeRichHtml,
  sanitizeSafeUrl,
} from '../lib/contentStudioEngine';
import {
  DYNAMIC_TOKEN_CATALOG,
  resolveDynamicTokens,
} from '../lib/dynamicTokensEngine';
import { ARTICLE_PILLARS } from '../lib/articlePillarMeta';
import type {
  AuthUser,
  CoursePackage,
  DynamicTokensPayload,
  EditorialArticle,
  ReusableBlockCategory,
  ReusableContentBlock,
} from '../types';
import { ArticleDynamicEmbedRenderer } from './ArticleDynamicEmbedRenderer';
import { ArticleEmbedToolbar } from './ArticleEmbedToolbar';
import { ArticleQualityAuditorPanel } from './ArticleQualityAuditorPanel';
import { BrandGalleryR2Uploader } from './BrandGalleryR2Uploader';
import { BrandedArticleImage } from './BrandedArticleImage';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';

export interface RichArticleBlocksStudioProps {
  user: AuthUser;
  articles: EditorialArticle[];
  reusableBlocks: ReusableContentBlock[];
  dynamicTokens?: DynamicTokensPayload;
  courses?: CoursePackage[];
  onRefresh: () => Promise<void>;
}

const ARTICLE_CATEGORIES = [
  'Thông báo Học vụ',
  'Tuyển sinh & Khai giảng',
  'Kinh nghiệm Học tập',
  'Hoạt động Trung tâm',
  'Lịch nghỉ lễ & Điều chỉnh',
];

const TEXT_COLORS = [
  '#0F172A',
  '#1E3A8A',
  '#065F46',
  '#B45309',
  '#BE123C',
  '#6D28D9',
  '#475569',
];

const HIGHLIGHT_COLORS = [
  'transparent',
  '#FEF08A',
  '#DBEAFE',
  '#D1FAE5',
  '#FCE7F3',
  '#FFEDD5',
];

const FONT_FAMILIES = [
  { label: 'Plus Jakarta Sans (Mặc định)', value: 'Plus Jakarta Sans, sans-serif' },
  { label: 'Georgia (Báo chí)', value: 'Georgia, serif' },
  { label: 'Times New Roman (Văn bản)', value: 'Times New Roman, serif' },
  { label: 'Monospace (Mã / Bảng số)', value: 'ui-monospace, monospace' },
];

async function compressLocalImage(file: File, maxWidth = 1400): Promise<string> {
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Ảnh vượt quá 15MB. Vui lòng chọn ảnh nhẹ hơn.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được định dạng ảnh.'));
      el.src = objectUrl;
    });
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không chuyển đổi được ảnh.'));
        reader.readAsDataURL(file);
      });
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    return canvas.toDataURL(outMime, 0.86);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const RichArticleBlocksStudio: React.FC<RichArticleBlocksStudioProps> = ({
  user,
  articles,
  reusableBlocks,
  dynamicTokens,
  courses = [],
  onRefresh,
}) => {
  const normalizedBlocks = useMemo(
    () => ensureDefaultReusableBlocks(reusableBlocks),
    [reusableBlocks],
  );

  const [subView, setSubView] = useState<'EDITOR' | 'LIST' | 'BLOCKS' | 'BRAND_R2' | 'AUDIT_60'>('EDITOR');
  const [focusR2ArticleCode, setFocusR2ArticleCode] = useState<string | null>(null);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [uploadingCoverR2, setUploadingCoverR2] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(ARTICLE_CATEGORIES[0]);
  const [excerpt, setExcerpt] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED'>('PUBLISHED');
  const [featured, setFeatured] = useState(false);
  const [pillar, setPillar] = useState<number | ''>('');
  const [brandCoverCode, setBrandCoverCode] = useState('');
  const [coverR2Key, setCoverR2Key] = useState('');
  const [linkedCourseId, setLinkedCourseId] = useState('');
  const [linkedModule, setLinkedModule] = useState('');
  const [htmlValue, setHtmlValue] = useState(
    '<p>Nhập nội dung bài viết tại đây. Bạn có thể định dạng như Google Docs, chèn bảng, chèn ảnh từ máy tính hoặc Google Drive, chèn <strong>Biến số động {{token}}</strong> và bấm <strong>Chèn tại con trỏ</strong> ở cột Block tĩnh bên phải.</p>',
  );
  const [previewMode, setPreviewMode] = useState(false);

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Popovers for Link / Table / Image / Dynamic Tokens
  const [showLinkBox, setShowLinkBox] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkLabel, setLinkLabel] = useState('');

  const [showTableBox, setShowTableBox] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);

  const [showImageBox, setShowImageBox] = useState(false);
  const [insertImgUrl, setInsertImgUrl] = useState('');
  const [insertImgCaption, setInsertImgCaption] = useState('');
  const [insertImgWidth, setInsertImgWidth] = useState<'50%' | '75%' | '100%'>('100%');

  const [showTokenBox, setShowTokenBox] = useState(false);
  const [showEmbedBox, setShowEmbedBox] = useState(false);
  const [tokenSearch, setTokenSearch] = useState('');
  const [listPillarFilter, setListPillarFilter] = useState<number | 'ALL'>('ALL');
  const [listSearch, setListSearch] = useState('');

  // Google Drive picker & 20-image contextual library state
  const [driveTarget, setDriveTarget] = useState<'COVER' | 'INLINE' | null>(null);
  const [showCoverGallery, setShowCoverGallery] = useState(false);
  const [coverGalleryTopic, setCoverGalleryTopic] = useState<ActivityImageTopic>('ALL');

  // Reusable block filter & modal CRUD state
  const [blockFilter, setBlockFilter] = useState<ReusableBlockCategory | 'ALL'>('ALL');
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [blockName, setBlockName] = useState('');
  const [blockCategory, setBlockCategory] = useState<ReusableBlockCategory>('CUSTOM');
  const [blockDesc, setBlockDesc] = useState('');
  const [blockHtml, setBlockHtml] = useState('');
  const [savingBlock, setSavingBlock] = useState(false);
  const [confirmDeleteArticleId, setConfirmDeleteArticleId] = useState<string | null>(null);
  const [confirmDeleteBlockId, setConfirmDeleteBlockId] = useState<string | null>(null);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const blockEditorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);
  const coverR2FileInputRef = useRef<HTMLInputElement | null>(null);
  const inlineFileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  // Sync HTML into contentEditable when switching article or exiting preview
  useEffect(() => {
    if (subView === 'EDITOR' && !previewMode && editorRef.current) {
      if (editorRef.current.innerHTML !== htmlValue) {
        editorRef.current.innerHTML = sanitizeRichHtml(htmlValue);
      }
    }
  }, [editingArticleId, subView, previewMode]);

  useEffect(() => {
    if (blockModalOpen && blockEditorRef.current) {
      blockEditorRef.current.innerHTML = sanitizeRichHtml(blockHtml);
    }
  }, [blockModalOpen, editingBlockId]);

  const captureCaretSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
    const range = sel.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const syncFromEditor = () => {
    if (editorRef.current) {
      setHtmlValue(editorRef.current.innerHTML);
    }
  };

  const execEditorCommand = (command: string, value?: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    if (savedRangeRef.current) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      }
    }
    document.execCommand(command, false, value);
    captureCaretSelection();
    syncFromEditor();
  };

  /**
   * Inserts sanitized HTML cleanly as an editable copy right at the saved cursor Range
   * (or at the bottom of the article if cursor wasn't inside the canvas).
   */
  const insertHtmlAtCursor = (rawHtml: string, successLabel?: string) => {
    const clean = sanitizeRichHtml(rawHtml);
    if (!clean) return;
    if (previewMode) setPreviewMode(false);

    window.setTimeout(() => {
      const editor = editorRef.current;
      if (!editor) return;
      editor.focus();
      const sel = window.getSelection();
      let range: Range | null = null;

      if (savedRangeRef.current && editor.contains(savedRangeRef.current.commonAncestorContainer)) {
        range = savedRangeRef.current.cloneRange();
      } else if (sel && sel.rangeCount > 0 && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        range = sel.getRangeAt(0).cloneRange();
      }

      const template = document.createElement('template');
      template.innerHTML = `${clean}<p><br></p>`;
      const fragment = template.content;
      const lastInsertedNode = fragment.lastChild;

      if (range && sel) {
        range.deleteContents();
        range.insertNode(fragment);
        if (lastInsertedNode) {
          const nextRange = document.createRange();
          nextRange.setStartAfter(lastInsertedNode);
          nextRange.collapse(true);
          sel.removeAllRanges();
          sel.addRange(nextRange);
          savedRangeRef.current = nextRange.cloneRange();
        }
      } else {
        editor.appendChild(fragment);
        const endRange = document.createRange();
        endRange.selectNodeContents(editor);
        endRange.collapse(false);
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(endRange);
        }
        savedRangeRef.current = endRange.cloneRange();
      }

      syncFromEditor();
      if (successLabel) {
        showToast('ok', successLabel);
      }
    }, 0);
  };

  const handleInsertLink = () => {
    const safeHref = sanitizeSafeUrl(linkUrl, false);
    if (!safeHref) {
      showToast('err', 'Liên kết phải bắt đầu bằng https://, http://, mailto:, tel: hoặc #');
      return;
    }
    const text = (linkLabel.trim() || safeHref).replace(/[<>]/g, '');
    insertHtmlAtCursor(
      `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="color: #1D4ED8; text-decoration: underline; font-weight: 600;">${text}</a>`,
      'Đã chèn liên kết tại vị trí con trỏ.',
    );
    setShowLinkBox(false);
    setLinkUrl('https://');
    setLinkLabel('');
  };

  const handleInsertTable = () => {
    const r = Math.min(12, Math.max(2, tableRows));
    const c = Math.min(8, Math.max(2, tableCols));
    const headCells = Array.from({ length: c })
      .map(
        (_, i) =>
          `<th style="border: 1px solid #CBD5E1; padding: 8px; background-color: #EFF6FF; text-align: left;">Cột ${i + 1}</th>`,
      )
      .join('');
    const bodyRows = Array.from({ length: r - 1 })
      .map(
        () =>
          `<tr>${Array.from({ length: c })
            .map(() => `<td style="border: 1px solid #CBD5E1; padding: 8px;">Nội dung</td>`)
            .join('')}</tr>`,
      )
      .join('');

    insertHtmlAtCursor(
      `<table style="width: 100%; border-collapse: collapse; margin-top: 12px; margin-bottom: 12px;"><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table>`,
      `Đã chèn bảng ${r}×${c} tại vị trí con trỏ.`,
    );
    setShowTableBox(false);
  };

  const handleInsertImageIntoArticle = (imgSrc: string, captionText?: string) => {
    const safeSrc = sanitizeSafeUrl(imgSrc, true);
    if (!safeSrc) {
      showToast('err', 'Địa chỉ ảnh không hợp lệ.');
      return;
    }
    const safeCaption = (captionText || '').trim().replace(/[<>]/g, '');
    const figureHtml = `<figure style="margin-top: 14px; margin-bottom: 14px; text-align: center;"><img src="${safeSrc}" alt="${safeCaption || 'Ảnh minh họa bài viết'}" style="width: ${insertImgWidth}; max-width: 100%; border-radius: 12px; border: 1px solid #E2E8F0; display: inline-block;" />${
      safeCaption
        ? `<figcaption style="font-size: 13px; color: #64748B; margin-top: 6px; font-style: italic;">${safeCaption}</figcaption>`
        : ''
    }</figure>`;
    insertHtmlAtCursor(figureHtml, 'Đã chèn hình ảnh vào bài viết tại vị trí con trỏ.');
    setShowImageBox(false);
    setInsertImgUrl('');
    setInsertImgCaption('');
  };

  const insertInlineTokenAtCursor = (tokenStr: string, label: string) => {
    if (previewMode) setPreviewMode(false);
    window.setTimeout(() => {
      const editor = editorRef.current;
      if (!editor) return;
      editor.focus();
      const sel = window.getSelection();
      let range: Range | null = null;
      if (savedRangeRef.current && editor.contains(savedRangeRef.current.commonAncestorContainer)) {
        range = savedRangeRef.current.cloneRange();
      } else if (sel && sel.rangeCount > 0 && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        range = sel.getRangeAt(0).cloneRange();
      }
      const textNode = document.createTextNode(tokenStr);
      if (range && sel) {
        range.deleteContents();
        range.insertNode(textNode);
        const nextRange = document.createRange();
        nextRange.setStartAfter(textNode);
        nextRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nextRange);
        savedRangeRef.current = nextRange.cloneRange();
      } else {
        editor.appendChild(textNode);
      }
      syncFromEditor();
      showToast('ok', `Đã chèn biến số động ${tokenStr} (${label}).`);
    }, 0);
  };

  const handleStartNewArticle = () => {
    setEditingArticleId(null);
    setTitle('');
    setCategory(ARTICLE_CATEGORIES[0]);
    setExcerpt('');
    setCoverImageUrl('');
    setStatus('PUBLISHED');
    setFeatured(false);
    setPillar('');
    setBrandCoverCode('');
    setCoverR2Key('');
    setLinkedCourseId('');
    setLinkedModule('');
    setHtmlValue(
      '<p>Bắt đầu soạn thảo bài viết mới tại đây. Bạn có thể bấm các nút định dạng phía trên, chèn biến số động <strong>{{token}}</strong> hoặc chèn nhanh 5 Block tĩnh ở cột bên phải.</p>',
    );
    setPreviewMode(false);
    setSubView('EDITOR');
  };

  const handleEditArticle = (article: EditorialArticle) => {
    setEditingArticleId(article.id);
    setTitle(article.title);
    setCategory(article.category || ARTICLE_CATEGORIES[0]);
    setExcerpt(article.excerpt || '');
    setCoverImageUrl(article.coverImageUrl || '');
    setStatus(article.status);
    setFeatured(Boolean(article.featured));
    setPillar(typeof article.pillar === 'number' ? article.pillar : '');
    setBrandCoverCode(article.brandCoverCode || '');
    setCoverR2Key(article.coverR2Key || '');
    setLinkedCourseId(article.linkedCourseId || '');
    setLinkedModule(article.linkedModule || '');
    setHtmlValue(article.contentHtml || '<p></p>');
    setPreviewMode(false);
    setSubView('EDITOR');
  };

  const handleSaveArticle = async (overrideStatus?: 'DRAFT' | 'PUBLISHED') => {
    const finalTitle = title.trim();
    const currentHtml = editorRef.current ? editorRef.current.innerHTML : htmlValue;
    const sanitized = sanitizeRichHtml(currentHtml);

    if (!finalTitle) {
      showToast('err', 'Vui lòng nhập tiêu đề bài viết trước khi lưu.');
      return;
    }
    if (!sanitized || sanitized.replace(/<[^>]+>/g, '').trim().length < 5) {
      showToast('err', 'Nội dung bài viết còn quá ngắn. Vui lòng nhập thêm nội dung.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: finalTitle,
        category,
        excerpt: excerpt.trim(),
        coverImageUrl: coverImageUrl.trim(),
        coverR2Key: coverR2Key.trim() || undefined,
        contentHtml: sanitized,
        status: overrideStatus || status,
        featured,
        pillar: pillar === '' ? undefined : Number(pillar),
        brandCoverCode: brandCoverCode.trim() || undefined,
        linkedCourseId: linkedCourseId.trim() || undefined,
        linkedModule: linkedModule.trim() || undefined,
      };
      if (editingArticleId) {
        await apiRequest(`/api/v1/articles/${encodeURIComponent(editingArticleId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast('ok', 'Đã cập nhật bài viết và đồng bộ lên trang chủ.');
      } else {
        const res = await apiRequest<{ article: EditorialArticle }>('/api/v1/articles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setEditingArticleId(res.article.id);
        showToast(
          'ok',
          (overrideStatus || status) === 'PUBLISHED'
            ? 'Đã xuất bản bài viết mới ra Frontend.'
            : 'Đã lưu bản nháp bài viết.',
        );
      }
      setStatus(overrideStatus || status);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Không thể lưu bài viết.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteArticle = async (articleId: string) => {
    try {
      await apiRequest(`/api/v1/articles/${encodeURIComponent(articleId)}`, {
        method: 'DELETE',
      });
      if (editingArticleId === articleId) {
        handleStartNewArticle();
      }
      setConfirmDeleteArticleId(null);
      showToast('ok', 'Đã xóa bài viết.');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Không xóa được bài viết.');
    }
  };

  // Block CRUD
  const openCreateBlockModal = () => {
    setEditingBlockId(null);
    setBlockName('');
    setBlockCategory('CUSTOM');
    setBlockDesc('');
    setBlockHtml(
      '<div style="background-color: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 12px; padding: 14px;"><p style="font-weight: 700; color: #1E3A8A;">TIÊU ĐỀ BLOCK TĨNH</p><p>Nhập nội dung mẫu thường dùng lặp lại để chèn nhanh vào mọi bài viết...</p></div>',
    );
    setBlockModalOpen(true);
  };

  const openEditBlockModal = (block: ReusableContentBlock) => {
    setEditingBlockId(block.id);
    setBlockName(block.name);
    setBlockCategory(block.category);
    setBlockDesc(block.description);
    setBlockHtml(block.htmlContent);
    setBlockModalOpen(true);
  };

  const handleDuplicateBlock = async (block: ReusableContentBlock) => {
    try {
      await apiRequest('/api/v1/content-blocks', {
        method: 'POST',
        body: JSON.stringify({
          name: `${block.name} (Bản sao)`,
          category: block.category,
          description: block.description,
          htmlContent: block.htmlContent,
        }),
      });
      showToast('ok', 'Đã nhân bản Block tĩnh thành công.');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Không nhân bản được Block tĩnh.');
    }
  };

  const handleSaveBlock = async () => {
    const cleanHtml = sanitizeRichHtml(
      blockEditorRef.current ? blockEditorRef.current.innerHTML : blockHtml,
    );
    if (!blockName.trim() || !cleanHtml) {
      showToast('err', 'Vui lòng nhập tên Block và nội dung hiển thị.');
      return;
    }
    setSavingBlock(true);
    try {
      const payload = {
        name: blockName.trim(),
        category: blockCategory,
        description: blockDesc.trim(),
        htmlContent: cleanHtml,
      };
      if (editingBlockId) {
        await apiRequest(`/api/v1/content-blocks/${encodeURIComponent(editingBlockId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast('ok', 'Đã cập nhật Block tĩnh.');
      } else {
        await apiRequest('/api/v1/content-blocks', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('ok', 'Đã tạo Block tĩnh mới trong thư viện.');
      }
      setBlockModalOpen(false);
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Không lưu được Block tĩnh.');
    } finally {
      setSavingBlock(false);
    }
  };

  const handleDeleteBlock = async (id: string) => {
    try {
      await apiRequest(`/api/v1/content-blocks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setConfirmDeleteBlockId(null);
      showToast('ok', 'Đã xóa Block tĩnh.');
      await onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Không xóa được Block tĩnh.');
    }
  };

  const filteredBlocks =
    blockFilter === 'ALL'
      ? normalizedBlocks
      : normalizedBlocks.filter((b) => b.category === blockFilter);

  return (
    <div className="space-y-5">
      {/* Top Studio Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900">
            Trình soạn thảo Bài viết chuẩn Google Docs &amp; Thư viện Block tĩnh
          </h3>
          <p className="text-xs text-slate-500">
            Soạn bài trực quan, lấy ảnh trực tiếp từ Google Drive cá nhân, chèn 5 Block tĩnh tại đúng
            vị trí con trỏ chuột (bản sao chỉnh sửa ngay tại chỗ).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['EDITOR', 'Soạn bài viết', FileText],
              ['LIST', `Kho bài viết (${articles.length})`, List],
              ['BLOCKS', `Quản lý Block tĩnh (${normalizedBlocks.length})`, Blocks],
              ['BRAND_R2', 'Kho Ảnh R2 (60 Slot A–F)', CloudUpload],
              ['AUDIT_60', 'Kiểm định 60 Bài & CRO', CheckCircle2],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubView(key)}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                subView === key
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleStartNewArticle}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
          >
            <FilePlus2 className="h-4 w-4" />
            Bài mới
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold ${
            toast.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="p-1 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* SUBVIEW 1: GOOGLE-DOCS-STYLE EDITOR + RIGHT REUSABLE BLOCKS SIDEBAR */}
      {subView === 'EDITOR' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Main Document Column */}
          <div className="space-y-4 xl:col-span-8">
            {/* Metadata panel */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    Tiêu đề bài viết
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ví dụ: Thông báo Khai giảng lớp Luyện thi lớp 10 đợt mới tại Nhân Trí"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 text-base font-bold text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    Chuyên mục
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-blue-700"
                  >
                    {ARTICLE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex-1">
                    <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                      Trạng thái
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'DRAFT' | 'PUBLISHED')}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-blue-700"
                    >
                      <option value="PUBLISHED">Xuất bản ra trang chủ</option>
                      <option value="DRAFT">Lưu bản nháp nội bộ</option>
                    </select>
                  </div>
                  <label className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={featured}
                      onChange={(e) => setFeatured(e.target.checked)}
                      className="h-4 w-4 rounded accent-blue-900"
                    />
                    Ghim nổi bật
                  </label>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    Mô tả ngắn (Sapo hiển thị ngoài thẻ tin — hỗ trợ biến số &#123;&#123;token&#125;&#125;)
                  </label>
                  <textarea
                    rows={2}
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    placeholder="Tóm tắt 1–2 câu để phụ huynh và học sinh nắm nhanh thông tin chính..."
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-blue-700"
                  />
                </div>

                {/* Phase 5 Master Plan: 6-Pillar & Branded Cover Metadata */}
                <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Trụ cột 60 Bài viết
                    </label>
                    <select
                      value={pillar}
                      onChange={(e) => setPillar(e.target.value ? Number(e.target.value) : '')}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800"
                    >
                      <option value="">-- Không phân trụ cột --</option>
                      {ARTICLE_PILLARS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code}: {p.shortName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Mã khung bìa (A-01..F-60)
                    </label>
                    <input
                      type="text"
                      value={brandCoverCode}
                      onChange={(e) => setBrandCoverCode(e.target.value.toUpperCase())}
                      placeholder="VD: A-01, C-22"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold font-mono text-blue-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Khóa học liên kết
                    </label>
                    <select
                      value={linkedCourseId}
                      onChange={(e) => setLinkedCourseId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800"
                    >
                      <option value="">-- Tự động theo bài --</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Module CTA cuối bài
                    </label>
                    <input
                      type="text"
                      list="linked-module-presets"
                      value={linkedModule}
                      onChange={(e) => setLinkedModule(e.target.value)}
                      placeholder="VD: Dự toán 30s · Kho Đề thi"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800"
                    />
                    <datalist id="linked-module-presets">
                      <option value="Công cụ Dự toán 30s" />
                      <option value="Form Học thử 1 chạm" />
                      <option value="Module Kho Đề thi (R2)" />
                      <option value="Module Kho Bài soạn (R2)" />
                      <option value="Cổng Phụ huynh (?mode=PARENT)" />
                      <option value="Cổng Học sinh · Kho Bài soạn" />
                      <option value="Đội ngũ {{stats.teachers_count}} GV" />
                    </datalist>
                  </div>
                </div>

                {/* Cover image selector */}
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    Ảnh bìa bài viết (Thư viện 20 ảnh Nhân Trí, tự chọn theo ngữ cảnh, tải từ máy hoặc Google Drive)
                  </label>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Mẹo: Nếu để trống khi tạo bài mới, hệ thống tự động chọn ngầm 1 ảnh bìa khớp chủ đề từ Thư viện 20 ảnh Nhân Trí (không trùng bài cũ).
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={coverImageUrl}
                      onChange={(e) => setCoverImageUrl(e.target.value)}
                      placeholder="Để trống để tự chọn theo ngữ cảnh, hoặc dán URL / chọn bên cạnh..."
                      className="min-w-[200px] flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-blue-700"
                    />
                    <input
                      ref={coverFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          const dataUrl = await compressLocalImage(f);
                          setCoverImageUrl(dataUrl);
                          showToast('ok', 'Đã tải ảnh bìa từ máy tính.');
                        } catch (err) {
                          showToast('err', err instanceof Error ? err.message : 'Lỗi đọc ảnh.');
                        } finally {
                          e.target.value = '';
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const picked = autoSelectContextualImageForArticle({
                          title: title || 'Hoạt động Trung Tâm Nhân Trí',
                          excerpt,
                          category,
                          seed: `${title}-${Date.now()}`,
                          existingUrls: articles
                            .map((a) => a.coverImageUrl)
                            .filter((u): u is string => Boolean(u) && u !== coverImageUrl),
                          allowSyntheticWhenExhausted: false,
                        });
                        setCoverImageUrl(picked.url);
                        showToast('ok', `Đã chọn ảnh khớp ngữ cảnh: ${picked.label}`);
                      }}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100 cursor-pointer"
                    >
                      <Sparkles className="h-4 w-4 text-amber-700" />
                      Gợi ý theo ngữ cảnh
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCoverGallery((v) => !v)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100 cursor-pointer"
                    >
                      <ImageIcon className="h-4 w-4" />
                      Thư viện ({ACTIVITY_PRESET_GALLERY.length})
                    </button>
                    <input
                      ref={coverR2FileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setUploadingCoverR2(true);
                        try {
                          const pNum =
                            pillar === ''
                              ? 1
                              : (Math.min(6, Math.max(1, Number(pillar))) as 1 | 2 | 3 | 4 | 5 | 6);
                          const setCode = pillarIdToSet(pNum);
                          const cleanCode = brandCoverCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
                          const spec = getBrandPillarSpec(pNum);
                          const r2Key = cleanCode
                            ? `public/brand-gallery/${setCode}/${cleanCode}.webp`
                            : spec.masterR2Key;
                          const processed = await processAndWatermarkBrandImage(f, {
                            maxWidth: 1600,
                            quality: 0.85,
                            includeCenterWatermark: true,
                            includeSafeBottomBar: false,
                            badgeCode: cleanCode || `BỘ ${setCode}`,
                          });
                          const uploaded = await uploadBrandGalleryImage({
                            r2Key,
                            imageBase64: processed.dataUrl,
                            mimeType: processed.mimeType,
                            articleId: editingArticleId || undefined,
                          });
                          setCoverImageUrl(uploaded.versionedUrl);
                          setCoverR2Key(uploaded.key);
                          showToast(
                            'ok',
                            `Đã đóng Logo chìm WebP (${Math.max(1, Math.round(uploaded.sizeBytes / 1024))} KB) & lưu lên R2: ${uploaded.key}`,
                          );
                          if (editingArticleId) {
                            await onRefresh();
                          }
                        } catch (err) {
                          showToast(
                            'err',
                            err instanceof Error ? err.message : 'Không tải được ảnh lên Cloudflare R2.',
                          );
                        } finally {
                          setUploadingCoverR2(false);
                          e.target.value = '';
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingCoverR2}
                      onClick={() => coverR2FileInputRef.current?.click()}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-950 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-blue-900 disabled:opacity-60 cursor-pointer"
                    >
                      <CloudUpload className="h-4 w-4 text-amber-300" />
                      {uploadingCoverR2 ? 'Đang đóng dấu & tải R2...' : 'Đóng Logo & Tải R2 (WebP)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => coverFileInputRef.current?.click()}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Upload className="h-4 w-4" />
                      Từ máy tính
                    </button>
                    <button
                      type="button"
                      onClick={() => setDriveTarget('COVER')}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-900 hover:bg-blue-100 cursor-pointer"
                    >
                      <FolderOpen className="h-4 w-4" />
                      Google Drive
                    </button>
                    {coverImageUrl && (
                      <button
                        type="button"
                        onClick={() => setCoverImageUrl('')}
                        className="inline-flex min-h-[42px] items-center rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        Xóa ảnh
                      </button>
                    )}
                  </div>

                  {showCoverGallery && (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {ACTIVITY_TOPIC_FILTERS.map((tf) => (
                          <button
                            key={tf.id}
                            type="button"
                            onClick={() => setCoverGalleryTopic(tf.id)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                              coverGalleryTopic === tf.id
                                ? 'bg-blue-900 text-white'
                                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {tf.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
                        {(coverGalleryTopic === 'ALL'
                          ? ACTIVITY_PRESET_GALLERY
                          : ACTIVITY_PRESET_GALLERY.filter((p) => p.topic === coverGalleryTopic)
                        ).map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setCoverImageUrl(preset.url);
                              setShowCoverGallery(false);
                              showToast('ok', `Đã chọn ảnh bìa: ${preset.label}`);
                            }}
                            className={`rounded-lg overflow-hidden border text-left transition-all cursor-pointer ${
                              coverImageUrl === preset.url
                                ? 'border-blue-900 ring-2 ring-blue-900/30'
                                : 'border-slate-200 hover:border-blue-400'
                            }`}
                          >
                            <div className="aspect-video bg-slate-200 overflow-hidden">
                              <img
                                src={preset.url}
                                alt={preset.label}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <p className="p-1.5 text-[10px] font-medium text-slate-700 truncate bg-white">
                              {preset.label}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {coverImageUrl && sanitizeSafeUrl(coverImageUrl, true) && (
                    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      <img
                        src={sanitizeSafeUrl(coverImageUrl, true)}
                        alt="Xem trước ảnh bìa"
                        className="h-40 w-full object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Google Docs Ribbon + Canvas */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {/* Sticky Toolbar */}
              <div className="sticky top-0 z-10 flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-3 py-2.5">
                <button
                  type="button"
                  title="Hoàn tác"
                  onClick={() => execEditorCommand('undo')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white hover:shadow-sm"
                >
                  <Undo2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Làm lại"
                  onClick={() => execEditorCommand('redo')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white hover:shadow-sm"
                >
                  <Redo2 className="h-4 w-4" />
                </button>

                <span className="mx-1 h-5 w-px bg-slate-300" />

                {/* Headings */}
                <button
                  type="button"
                  title="Tiêu đề lớn (H1)"
                  onClick={() => execEditorCommand('formatBlock', 'H1')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <Heading1 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Tiêu đề mục (H2)"
                  onClick={() => execEditorCommand('formatBlock', 'H2')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <Heading2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Tiêu đề phụ (H3)"
                  onClick={() => execEditorCommand('formatBlock', 'H3')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <Heading3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Đoạn văn thường"
                  onClick={() => execEditorCommand('formatBlock', 'P')}
                  className="h-9 rounded-lg px-2 text-xs font-bold text-slate-700 hover:bg-white"
                >
                  P
                </button>

                <select
                  aria-label="Phông chữ"
                  onChange={(e) => {
                    if (e.target.value) execEditorCommand('fontName', e.target.value);
                  }}
                  defaultValue=""
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700"
                >
                  <option value="" disabled>
                    Phông chữ
                  </option>
                  {FONT_FAMILIES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Cỡ chữ"
                  onChange={(e) => {
                    if (e.target.value) execEditorCommand('fontSize', e.target.value);
                  }}
                  defaultValue=""
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700"
                >
                  <option value="" disabled>
                    Cỡ chữ
                  </option>
                  <option value="2">Nhỏ (13px)</option>
                  <option value="3">Chuẩn (16px)</option>
                  <option value="4">Vừa (18px)</option>
                  <option value="5">Lớn (22px)</option>
                  <option value="6">Rất lớn (28px)</option>
                </select>

                <span className="mx-1 h-5 w-px bg-slate-300" />

                {/* Formatting */}
                <button
                  type="button"
                  title="In đậm"
                  onClick={() => execEditorCommand('bold')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <Bold className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="In nghiêng"
                  onClick={() => execEditorCommand('italic')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <Italic className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Gạch chân"
                  onClick={() => execEditorCommand('underline')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <Underline className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Gạch ngang"
                  onClick={() => execEditorCommand('strikeThrough')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <Strikethrough className="h-4 w-4" />
                </button>

                {/* Text Color swatches */}
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-1.5 py-1">
                  <span className="text-[10px] font-bold text-slate-500">Chữ</span>
                  {TEXT_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      title={`Màu chữ ${color}`}
                      onClick={() => execEditorCommand('foreColor', color)}
                      className="h-4 w-4 rounded-full border border-slate-300"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>

                {/* Highlight Color swatches */}
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-1.5 py-1">
                  <span className="text-[10px] font-bold text-slate-500">Nền</span>
                  {HIGHLIGHT_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      title={`Đánh dấu nền ${color}`}
                      onClick={() => execEditorCommand('hiliteColor', color)}
                      className="h-4 w-4 rounded border border-slate-300"
                      style={{ backgroundColor: color === 'transparent' ? '#FFFFFF' : color }}
                    />
                  ))}
                </div>

                <span className="mx-1 h-5 w-px bg-slate-300" />

                {/* Alignment */}
                <button
                  type="button"
                  title="Căn trái"
                  onClick={() => execEditorCommand('justifyLeft')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <AlignLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Căn giữa"
                  onClick={() => execEditorCommand('justifyCenter')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <AlignCenter className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Căn phải"
                  onClick={() => execEditorCommand('justifyRight')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <AlignRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Căn đều"
                  onClick={() => execEditorCommand('justifyFull')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <AlignJustify className="h-4 w-4" />
                </button>

                <span className="mx-1 h-5 w-px bg-slate-300" />

                {/* Lists, Quote, Divider, Table, Link, Image */}
                <button
                  type="button"
                  title="Danh sách chấm tròn"
                  onClick={() => execEditorCommand('insertUnorderedList')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <List className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Danh sách đánh số"
                  onClick={() => execEditorCommand('insertOrderedList')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <ListOrdered className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Trích dẫn nổi bật"
                  onClick={() =>
                    insertHtmlAtCursor(
                      '<blockquote style="background-color: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px; padding: 12px 16px; color: #334155; font-style: italic; margin-top: 10px; margin-bottom: 10px;">Nhập câu trích dẫn hoặc điểm nhấn quan trọng tại đây...</blockquote>',
                    )
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <Quote className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Đường kẻ phân đoạn"
                  onClick={() => insertHtmlAtCursor('<hr style="border: 0; border-top: 1px solid #CBD5E1; margin-top: 16px; margin-bottom: 16px;" />')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Chèn bảng biểu"
                  onClick={() => {
                    captureCaretSelection();
                    setShowTableBox((v) => !v);
                    setShowLinkBox(false);
                    setShowImageBox(false);
                  }}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <Table2 className="h-4 w-4" />
                  Bảng
                </button>
                <button
                  type="button"
                  title="Chèn liên kết"
                  onClick={() => {
                    captureCaretSelection();
                    setShowLinkBox((v) => !v);
                    setShowTableBox(false);
                    setShowImageBox(false);
                  }}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <Link2 className="h-4 w-4" />
                  Link
                </button>
                <button
                  type="button"
                  title="Chèn ảnh từ máy tính hoặc Google Drive"
                  onClick={() => {
                    captureCaretSelection();
                    setShowImageBox((v) => !v);
                    setShowTableBox(false);
                    setShowLinkBox(false);
                    setShowTokenBox(false);
                  }}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-bold text-blue-900 hover:bg-blue-100"
                >
                  <ImageIcon className="h-4 w-4" />
                  Chèn Ảnh / Drive
                </button>
                <button
                  type="button"
                  title="Chèn biến số động tự cập nhật giá & ưu đãi từ KV"
                  onClick={() => {
                    captureCaretSelection();
                    setShowTokenBox((v) => !v);
                    setShowEmbedBox(false);
                    setShowTableBox(false);
                    setShowLinkBox(false);
                    setShowImageBox(false);
                  }}
                  className={`inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold ${
                    showTokenBox
                      ? 'border-indigo-900 bg-indigo-900 text-white'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-950 hover:bg-indigo-100'
                  }`}
                >
                  <Braces className="h-4 w-4" />
                  Biến số động
                </button>
                <button
                  type="button"
                  title="Chèn 7 thẻ Dữ liệu sống [[embed:...]] (Khóa học, Video, Thư viện ảnh, 6 Phát minh, So sánh, CTA)"
                  onClick={() => {
                    captureCaretSelection();
                    setShowEmbedBox((v) => !v);
                    setShowTokenBox(false);
                    setShowTableBox(false);
                    setShowLinkBox(false);
                    setShowImageBox(false);
                  }}
                  className={`inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold ${
                    showEmbedBox
                      ? 'border-emerald-900 bg-emerald-800 text-white'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-950 hover:bg-emerald-100'
                  }`}
                >
                  <Blocks className="h-4 w-4" />
                  Chèn Dữ Liệu Sống
                </button>

                <button
                  type="button"
                  onClick={() => {
                    syncFromEditor();
                    setPreviewMode((p) => !p);
                  }}
                  className={`ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold ${
                    previewMode
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Eye className="h-4 w-4" />
                  {previewMode ? 'Đang xem trước (Đã thay biến)' : 'Xem trước'}
                </button>
              </div>

              <ArticleEmbedToolbar
                open={showEmbedBox}
                onClose={() => setShowEmbedBox(false)}
                courses={courses}
                pillar={pillar}
                onInsertShortcode={(shortcode, label) => {
                  const paragraphs = shortcode
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean)
                    .map(
                      (line) =>
                        `<p style="background-color: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 8px; padding: 6px 10px; font-family: ui-monospace, monospace; font-size: 13px; color: #065F46;">${line
                          .replace(/&/g, '&amp;')
                          .replace(/</g, '&lt;')
                          .replace(/>/g, '&gt;')}</p>`,
                    )
                    .join('');
                  insertHtmlAtCursor(paragraphs, label);
                }}
              />

              {/* Popover: Insert Dynamic KV Token */}
              {showTokenBox && (
                <div className="space-y-2.5 border-b border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-indigo-950">
                      Chèn biến số động tại con trỏ (tự động đồng bộ từ Bảng giá KV khi xuất bản):
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={tokenSearch}
                        onChange={(e) => setTokenSearch(e.target.value)}
                        placeholder="Lọc biến (VD: robotics, cap2, hotline...)"
                        className="w-52 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowTokenBox(false)}
                        className="text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Đóng
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto">
                    {DYNAMIC_TOKEN_CATALOG.filter((item) => {
                      const q = tokenSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        item.label.toLowerCase().includes(q) ||
                        item.token.toLowerCase().includes(q) ||
                        item.group.toLowerCase().includes(q)
                      );
                    }).map((item) => {
                      const liveVal = dynamicTokens
                        ? resolveDynamicTokens(item.token, dynamicTokens, false)
                        : item.token;
                      return (
                        <button
                          key={item.token}
                          type="button"
                          onClick={() => insertInlineTokenAtCursor(item.token, item.label)}
                          className="text-left rounded-lg border border-indigo-200 bg-white px-2.5 py-2 hover:border-indigo-500 hover:bg-indigo-50 transition-colors cursor-pointer"
                        >
                          <p className="font-bold text-slate-900 truncate">{item.label}</p>
                          <p className="font-mono text-[11px] text-indigo-800 truncate">{item.token}</p>
                          {dynamicTokens && (
                            <p className="text-[11px] font-semibold font-mono-num text-emerald-700 truncate">
                              Hiện tại: {liveVal}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Popover: Insert Table */}
              {showTableBox && (
                <div className="flex flex-wrap items-center gap-3 border-b border-blue-100 bg-blue-50/70 px-4 py-3 text-xs">
                  <span className="font-bold text-blue-950">Chèn bảng tại vị trí con trỏ:</span>
                  <label className="flex items-center gap-1.5 font-semibold text-slate-700">
                    Số dòng
                    <input
                      type="number"
                      min={2}
                      max={12}
                      value={tableRows}
                      onChange={(e) => setTableRows(Number(e.target.value) || 3)}
                      className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-bold tabular-nums"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 font-semibold text-slate-700">
                    Số cột
                    <input
                      type="number"
                      min={2}
                      max={8}
                      value={tableCols}
                      onChange={(e) => setTableCols(Number(e.target.value) || 3)}
                      className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-bold tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleInsertTable}
                    className="rounded-lg bg-blue-900 px-3 py-1.5 font-bold text-white hover:bg-blue-800"
                  >
                    Chèn bảng
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTableBox(false)}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    Đóng
                  </button>
                </div>
              )}

              {/* Popover: Insert Link */}
              {showLinkBox && (
                <div className="flex flex-wrap items-center gap-2 border-b border-blue-100 bg-blue-50/70 px-4 py-3 text-xs">
                  <input
                    type="text"
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    placeholder="Chữ hiển thị (VD: Đăng ký ngay)"
                    className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                  />
                  <input
                    type="text"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://daythemnhantri.com"
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={handleInsertLink}
                    className="rounded-lg bg-blue-900 px-3 py-1.5 font-bold text-white hover:bg-blue-800"
                  >
                    Chèn liên kết
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLinkBox(false)}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    Đóng
                  </button>
                </div>
              )}

              {/* Popover: Insert Image (Computer / Google Drive / URL) */}
              {showImageBox && (
                <div className="space-y-3 border-b border-blue-100 bg-blue-50/70 px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-blue-950">Chèn hình ảnh vào vị trí con trỏ:</span>
                    <input
                      ref={inlineFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          const dataUrl = await compressLocalImage(f);
                          handleInsertImageIntoArticle(dataUrl, insertImgCaption || f.name.replace(/\.[^.]+$/, ''));
                        } catch (err) {
                          showToast('err', err instanceof Error ? err.message : 'Lỗi đọc ảnh.');
                        } finally {
                          e.target.value = '';
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => inlineFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-800 hover:bg-slate-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Tải từ máy tính
                    </button>
                    <button
                      type="button"
                      onClick={() => setDriveTarget('INLINE')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-1.5 font-bold text-white hover:bg-blue-800"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Chọn từ Google Drive cá nhân
                    </button>
                    <div className="ml-auto flex items-center gap-1">
                      <span className="font-semibold text-slate-600">Kích thước:</span>
                      {(['50%', '75%', '100%'] as const).map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setInsertImgWidth(w)}
                          className={`rounded-md px-2 py-1 font-bold ${
                            insertImgWidth === w
                              ? 'bg-blue-900 text-white'
                              : 'border border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={insertImgUrl}
                      onChange={(e) => setInsertImgUrl(e.target.value)}
                      placeholder="Hoặc dán URL ảnh (https://...)"
                      className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                    />
                    <input
                      type="text"
                      value={insertImgCaption}
                      onChange={(e) => setInsertImgCaption(e.target.value)}
                      placeholder="Chú thích ảnh (không bắt buộc)"
                      className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                    />
                    <button
                      type="button"
                      disabled={!insertImgUrl.trim()}
                      onClick={() => handleInsertImageIntoArticle(insertImgUrl, insertImgCaption)}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                    >
                      Chèn từ URL
                    </button>
                  </div>
                </div>
              )}

              {/* A4 Page Document Canvas */}
              <div className="bg-slate-100/80 p-4 sm:p-6">
                {previewMode ? (
                  <article className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
                    <p className="text-xs font-bold uppercase tracking-wider text-blue-800">
                      {category}
                      {brandCoverCode ? ` · Mã ${brandCoverCode}` : ''}
                    </p>
                    <h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                      {dynamicTokens
                        ? resolveDynamicTokens(title || 'Tiêu đề bài viết chưa nhập', dynamicTokens, false)
                        : title || 'Tiêu đề bài viết chưa nhập'}
                    </h1>
                    {excerpt && (
                      <p className="mt-3 text-base font-medium text-slate-600">
                        {dynamicTokens ? resolveDynamicTokens(excerpt, dynamicTokens, false) : excerpt}
                      </p>
                    )}
                    {(() => {
                      const previewPillar =
                        pillar === ''
                          ? undefined
                          : (Math.min(6, Math.max(1, Number(pillar))) as 1 | 2 | 3 | 4 | 5 | 6);
                      const resolvedHtml = sanitizeRichHtml(
                        dynamicTokens
                          ? resolveDynamicTokens(htmlValue, dynamicTokens, true)
                          : htmlValue,
                      );
                      const { beforeHtml, afterHtml } = splitArticleHtmlForInlineImage(resolvedHtml);
                      const crossInsert = getCrossInsertConfigForArticle({
                        pillar: previewPillar,
                        title: title || 'Xem trước bài viết',
                        brandCoverCode: brandCoverCode || undefined,
                      });
                      const derivedR2Key =
                        coverR2Key.trim() ||
                        (brandCoverCode && previewPillar
                          ? `public/brand-gallery/${pillarIdToSet(previewPillar)}/${brandCoverCode.trim().toUpperCase()}.webp`
                          : undefined);
                      return (
                        <>
                          {(coverImageUrl || brandCoverCode || previewPillar) && (
                            <div className="mt-5">
                              <BrandedArticleImage
                                variant="hero"
                                imageUrl={coverImageUrl || undefined}
                                coverR2Key={derivedR2Key}
                                title={title || 'Xem trước bìa thương hiệu'}
                                categoryLabel={category}
                                pillar={previewPillar}
                                coverCode={brandCoverCode || undefined}
                              />
                            </div>
                          )}
                          <div className="mt-6">
                            <ArticleDynamicEmbedRenderer
                              html={beforeHtml}
                              proseClassName="prose prose-slate max-w-none text-[15px] leading-relaxed [&_h1]:text-2xl [&_h1]:font-extrabold [&_h2]:mt-5 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mt-4 [&_h3]:text-lg [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2.5 [&_ul]:list-disc [&_ul]:pl-6"
                              slug={editingArticleId || 'xem-truoc'}
                              courses={courses}
                              stats={
                                dynamicTokens
                                  ? {
                                      activeStudents: dynamicTokens.stats.active_students,
                                      teachersCount: dynamicTokens.stats.teachers_count,
                                      groupSizeMax: dynamicTokens.stats.group_size_max,
                                      examSetsCount: dynamicTokens.stats.exam_sets_count,
                                      lessonPrepsCount: dynamicTokens.stats.lesson_preps_count,
                                    }
                                  : undefined
                              }
                            />
                          </div>
                          {afterHtml && (
                            <>
                              <div className="my-6">
                                <BrandedArticleImage
                                  variant="inline"
                                  imageUrl={crossInsert.imageUrl}
                                  fallbackUrl={crossInsert.fallbackUrl}
                                  title={crossInsert.label}
                                  pillar={crossInsert.pillar}
                                  categoryLabel={crossInsert.label}
                                  caption={crossInsert.caption}
                                  microCtaLabel={crossInsert.ctaLabel}
                                />
                              </div>
                              <ArticleDynamicEmbedRenderer
                                html={afterHtml}
                                proseClassName="prose prose-slate max-w-none text-[15px] leading-relaxed [&_h1]:text-2xl [&_h1]:font-extrabold [&_h2]:mt-5 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mt-4 [&_h3]:text-lg [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2.5 [&_ul]:list-disc [&_ul]:pl-6"
                                slug={editingArticleId || 'xem-truoc'}
                                courses={courses}
                                stats={
                                  dynamicTokens
                                    ? {
                                        activeStudents: dynamicTokens.stats.active_students,
                                        teachersCount: dynamicTokens.stats.teachers_count,
                                        groupSizeMax: dynamicTokens.stats.group_size_max,
                                        examSetsCount: dynamicTokens.stats.exam_sets_count,
                                        lessonPrepsCount: dynamicTokens.stats.lesson_preps_count,
                                      }
                                    : undefined
                                }
                              />
                            </>
                          )}
                        </>
                      );
                    })()}
                  </article>
                ) : (
                  <div
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    onKeyUp={captureCaretSelection}
                    onMouseUp={captureCaretSelection}
                    onFocus={captureCaretSelection}
                    onBlur={() => {
                      captureCaretSelection();
                      syncFromEditor();
                    }}
                    onInput={syncFromEditor}
                    className="mx-auto min-h-[460px] max-w-3xl rounded-xl border border-slate-200 bg-white p-6 text-[15px] leading-relaxed text-slate-900 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:p-10 [&_h1]:my-3 [&_h1]:text-2xl [&_h1]:font-extrabold [&_h2]:my-3 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-lg [&_h3]:font-bold [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6"
                  />
                )}
              </div>

              {/* Save Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4">
                <p className="text-xs text-slate-500">
                  Tác giả: <strong className="text-slate-700">{user.name}</strong> · Nội dung tự động
                  lọc bảo mật HTML trước khi xuất bản.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveArticle('DRAFT')}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Lưu nháp
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveArticle('PUBLISHED')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-900 px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    {saving
                      ? 'Đang lưu...'
                      : editingArticleId
                      ? 'Cập nhật & Xuất bản'
                      : 'Xuất bản bài viết'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Sidebar: 5 Reusable Static Content Blocks + Insert At Cursor */}
          <div className="space-y-4 xl:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">
                    Block tĩnh chèn nhanh tại con trỏ
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Đặt con trỏ trong bài viết rồi bấm Chèn — bản sao sửa được ngay tại chỗ.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateBlockModal}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-blue-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Block mới
                </button>
              </div>

              {/* Category filter */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setBlockFilter('ALL')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    blockFilter === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Tất cả ({normalizedBlocks.length})
                </button>
                {(Object.keys(REUSABLE_BLOCK_CATEGORY_LABELS) as ReusableBlockCategory[]).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setBlockFilter(cat)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        blockFilter === cat
                          ? 'bg-blue-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {REUSABLE_BLOCK_CATEGORY_LABELS[cat]}
                    </button>
                  ),
                )}
              </div>

              {/* Block Cards */}
              <div className="mt-4 max-h-[680px] space-y-3 overflow-y-auto pr-1">
                {filteredBlocks.map((block) => (
                  <div
                    key={block.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-blue-300 hover:bg-white"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wide text-blue-800">
                          {REUSABLE_BLOCK_CATEGORY_LABELS[block.category]}
                        </p>
                        <h5 className="mt-0.5 text-sm font-extrabold text-slate-900">
                          {block.name}
                        </h5>
                      </div>
                    </div>
                    {block.description && (
                      <p className="mt-1 text-xs text-slate-600">{block.description}</p>
                    )}

                    {/* Compact visual preview */}
                    <div
                      className="mt-2.5 max-h-28 overflow-hidden rounded-lg border border-slate-200 bg-white p-2 text-[11px] text-slate-700"
                      dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(block.htmlContent) }}
                    />

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          insertHtmlAtCursor(
                            block.htmlContent,
                            `Đã chèn "${block.name}" vào vị trí con trỏ (sửa trực tiếp ngay tại chỗ).`,
                          )
                        }
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Chèn tại con trỏ
                      </button>
                      <button
                        type="button"
                        title="Sửa block tĩnh"
                        onClick={() => openEditBlockModal(block)}
                        className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Nhân bản block"
                        onClick={() => void handleDuplicateBlock(block)}
                        className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW 2: ARTICLES LIST (60-Article 6-Pillar Ecosystem Filterable) */}
      {subView === 'LIST' && (() => {
        const q = listSearch.trim().toLowerCase();
        const filteredArticles = articles.filter((art) => {
          if (listPillarFilter !== 'ALL' && art.pillar !== listPillarFilter) return false;
          if (!q) return true;
          return (
            art.title.toLowerCase().includes(q) ||
            (art.excerpt || '').toLowerCase().includes(q) ||
            (art.brandCoverCode || '').toLowerCase().includes(q) ||
            (art.category || '').toLowerCase().includes(q)
          );
        });
        return (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-extrabold text-slate-900">
                  Hệ sinh thái Bài viết ({filteredArticles.length} / {articles.length} bài)
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lọc theo 6 trụ cột nội dung (A-01 đến F-60) để chỉnh sửa trực tiếp; các biến số &#123;&#123;token&#125;&#125; được giữ nguyên dạng mã khi mở soạn thảo.
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartNewArticle}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
              >
                <FilePlus2 className="h-4 w-4" />
                Soạn bài mới
              </button>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setListPillarFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    listPillarFilter === 'ALL'
                      ? 'bg-blue-950 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Tất cả ({articles.length})
                </button>
                {ARTICLE_PILLARS.map((p) => {
                  const count = articles.filter((a) => a.pillar === p.id).length;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setListPillarFilter(p.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        listPillarFilter === p.id
                          ? 'bg-blue-950 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {p.code} · {p.shortName} ({count})
                    </button>
                  );
                })}
              </div>
              <div className="relative w-full lg:w-64 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="Tìm mã A-01, tiêu đề, chủ đề..."
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs text-slate-900"
                />
              </div>
            </div>

            {filteredArticles.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-500">
                Không có bài viết nào khớp bộ lọc hiện tại.
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {filteredArticles.map((art) => (
                  <div
                    key={art.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-4"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      {(() => {
                        const resolvedThumb = resolveArticleCoverDisplayUrl({
                          coverImageUrl: art.coverImageUrl,
                          coverR2Key: art.coverR2Key,
                          pillar: art.pillar,
                        });
                        const thumbUrl = sanitizeSafeUrl(resolvedThumb.primaryUrl, true);
                        const fallbackThumb = sanitizeSafeUrl(resolvedThumb.fallbackUrl, true);
                        return thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={art.title}
                            loading="lazy"
                            onError={(e) => {
                              if (fallbackThumb && e.currentTarget.src !== fallbackThumb) {
                                e.currentTarget.src = fallbackThumb;
                              }
                            }}
                            className="h-16 w-24 shrink-0 rounded-lg border border-slate-200 object-cover bg-[#0F2942]"
                          />
                        ) : (
                          <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                            <FileText className="h-6 w-6" />
                          </div>
                        );
                      })()}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {art.brandCoverCode && (
                            <>
                              <span className="font-mono font-extrabold text-indigo-900">
                                {art.brandCoverCode}
                              </span>
                              <span className="text-slate-300">·</span>
                            </>
                          )}
                          <span className="font-bold text-blue-800">{art.category}</span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={`font-bold ${
                              art.status === 'PUBLISHED' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {art.status === 'PUBLISHED' ? 'Đang xuất bản' : 'Bản nháp'}
                          </span>
                          {art.featured && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="font-bold text-amber-600">Nổi bật</span>
                            </>
                          )}
                        </div>
                        <h5 className="mt-0.5 truncate text-sm font-extrabold text-slate-900">
                          {art.title}
                        </h5>
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                          {art.excerpt || 'Không có mô tả ngắn'} · Cập nhật{' '}
                          {new Date(art.updatedAt).toLocaleString('vi-VN')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleEditArticle(art)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Chỉnh sửa
                      </button>
                      {confirmDeleteArticleId === art.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDeleteArticle(art.id)}
                            className="min-h-[40px] rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                          >
                            Xác nhận xóa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteArticleId(null)}
                            className="min-h-[40px] rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteArticleId(art.id)}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* SUBVIEW 3: FULL REUSABLE BLOCKS MANAGEMENT */}
      {subView === 'BLOCKS' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-base font-extrabold text-slate-900">
                Thư viện Block tĩnh dùng lại ({normalizedBlocks.length} mẫu)
              </h4>
              <p className="text-xs text-slate-500">
                Quản lý 5 Block chuẩn của Nhân Trí và tạo thêm các khối thông tin lặp lại (chính sách,
                lịch khai giảng, bảng học phí, ghi chú phụ huynh...).
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateBlockModal}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              Tạo Block tĩnh mới
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {normalizedBlocks.map((block) => (
              <div
                key={block.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-blue-800">
                        {REUSABLE_BLOCK_CATEGORY_LABELS[block.category]}
                        {block.isSystemDefault ? ' · Mẫu chuẩn Nhân Trí' : ''}
                      </p>
                      <h5 className="mt-0.5 text-sm font-extrabold text-slate-900">{block.name}</h5>
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{block.description}</p>
                  <div
                    className="mt-3 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 text-xs"
                    dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(block.htmlContent) }}
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSubView('EDITOR');
                      insertHtmlAtCursor(
                        block.htmlContent,
                        `Đã chèn "${block.name}" vào trình soạn thảo bài viết.`,
                      );
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-800"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Chèn vào bài viết
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditBlockModal(block)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDuplicateBlock(block)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Nhân bản
                  </button>
                  {confirmDeleteBlockId === block.id ? (
                    <div className="ml-auto flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDeleteBlock(block.id)}
                        className="min-h-[38px] rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                      >
                        Xác nhận xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteBlockId(null)}
                        className="min-h-[38px] rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-600"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteBlockId(block.id)}
                      className="ml-auto inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBVIEW 4: CLOUDFLARE R2 BRAND GALLERY (60-SLOT STUDIO A-01..F-10 + WATERMARK PROCESSOR) */}
      {subView === 'BRAND_R2' && (
        <BrandGalleryR2Uploader
          articles={articles}
          focusArticleCode={focusR2ArticleCode}
          onUploaded={onRefresh}
          onNotice={showToast}
        />
      )}

      {/* SUBVIEW 5: PHASE 5 DETERMINISTIC ARTICLE QUALITY AUDITOR (0-100 SCORE & 0/60 -> 60/60 PROGRESS) */}
      {subView === 'AUDIT_60' && (
        <ArticleQualityAuditorPanel
          articles={articles}
          onEditArticle={(art) => handleEditArticle(art)}
          onUploadArticleCover={(code) => {
            setFocusR2ArticleCode(code);
            setSubView('BRAND_R2');
          }}
        />
      )}

      {/* Modal: Create / Edit Reusable Block */}
      {blockModalOpen && (
        <div
          className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
              <h4 className="text-base font-extrabold text-slate-900">
                {editingBlockId ? 'Chỉnh sửa Block tĩnh' : 'Tạo Block tĩnh mới'}
              </h4>
              <button
                type="button"
                onClick={() => setBlockModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500">
                    Tên Block tĩnh
                  </label>
                  <input
                    type="text"
                    value={blockName}
                    onChange={(e) => setBlockName(e.target.value)}
                    placeholder="VD: Thông tin chuyển khoản VietQR chuẩn"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500">
                    Nhóm mục đích
                  </label>
                  <select
                    value={blockCategory}
                    onChange={(e) => setBlockCategory(e.target.value as ReusableBlockCategory)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-blue-700"
                  >
                    {(Object.keys(REUSABLE_BLOCK_CATEGORY_LABELS) as ReusableBlockCategory[]).map(
                      (k) => (
                        <option key={k} value={k}>
                          {REUSABLE_BLOCK_CATEGORY_LABELS[k]}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500">
                  Mô tả ngắn (giúp admin nhận diện nhanh)
                </label>
                <input
                  type="text"
                  value={blockDesc}
                  onChange={(e) => setBlockDesc(e.target.value)}
                  placeholder="Khi nào nên chèn block này?"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-700"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500">
                  Nội dung trực quan của Block (chỉnh sửa trực tiếp bên dưới)
                </label>
                <div className="mt-1.5 flex items-center gap-1 rounded-t-xl border border-b-0 border-slate-300 bg-slate-50 px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => document.execCommand('bold')}
                    className="rounded px-2 py-1 text-xs font-bold hover:bg-white"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onClick={() => document.execCommand('italic')}
                    className="rounded px-2 py-1 text-xs italic hover:bg-white"
                  >
                    I
                  </button>
                  <button
                    type="button"
                    onClick={() => document.execCommand('underline')}
                    className="rounded px-2 py-1 text-xs underline hover:bg-white"
                  >
                    U
                  </button>
                  <button
                    type="button"
                    onClick={() => document.execCommand('insertUnorderedList')}
                    className="rounded px-2 py-1 text-xs font-semibold hover:bg-white"
                  >
                    • Danh sách
                  </button>
                </div>
                <div
                  ref={blockEditorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={() => {
                    if (blockEditorRef.current) setBlockHtml(blockEditorRef.current.innerHTML);
                  }}
                  className="min-h-[180px] rounded-b-xl border border-slate-300 bg-white p-4 text-sm leading-relaxed outline-none focus:border-blue-600"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setBlockModalOpen(false)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={savingBlock}
                onClick={() => void handleSaveBlock()}
                className="min-h-[42px] rounded-xl bg-blue-900 px-5 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {savingBlock ? 'Đang lưu...' : 'Lưu Block tĩnh'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Personal Google Drive Image Picker */}
      <GoogleDrivePickerModal
        open={driveTarget !== null}
        mode="IMAGES"
        title={
          driveTarget === 'COVER'
            ? 'Chọn ảnh bìa bài viết từ Google Drive cá nhân'
            : 'Chọn ảnh chèn vào bài viết từ Google Drive cá nhân'
        }
        onSelectImage={(dataUrl, fileName) => {
          if (driveTarget === 'COVER') {
            setCoverImageUrl(dataUrl);
            showToast('ok', `Đã chọn ảnh bìa "${fileName}" từ Google Drive.`);
          } else if (driveTarget === 'INLINE') {
            handleInsertImageIntoArticle(
              dataUrl,
              insertImgCaption || fileName.replace(/\.[^.]+$/, ''),
            );
          }
          setDriveTarget(null);
        }}
        onClose={() => setDriveTarget(null)}
      />
    </div>
  );
};
