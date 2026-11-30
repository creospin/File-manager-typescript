import {
  File,
  FileArchive,
  FileAudio,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  Image as ImageIcon,
} from 'lucide-react';
import { useId, useState } from 'react';
import { getFilePreviewUrl } from '../../services/api';
import type { ExplorerItem, FileItem } from '../../types/explorer';
import { getFileCategory, isImagePreviewable } from '../../utils/formatters';

interface FileIconProps {
  item: ExplorerItem;
  size?: 'sm' | 'md' | 'lg';
  showThumbnail?: boolean;
  shareToken?: string;
}

const CATEGORY_GRADIENTS: Record<string, { from: string; to: string; fillFrom?: string; fillTo?: string }> = {
  folder: { from: '#FCD34D', to: '#D97706', fillFrom: 'rgba(251, 191, 36, 0.28)', fillTo: 'rgba(217, 119, 6, 0.08)' },
  image: { from: '#67E8F9', to: '#2563EB', fillFrom: 'rgba(56, 189, 248, 0.16)', fillTo: 'rgba(37, 99, 235, 0.04)' },
  video: { from: '#C4B5FD', to: '#7C3AED', fillFrom: 'rgba(167, 139, 250, 0.16)', fillTo: 'rgba(124, 58, 237, 0.04)' },
  audio: { from: '#6EE7B7', to: '#0D9488', fillFrom: 'rgba(52, 211, 153, 0.16)', fillTo: 'rgba(13, 148, 136, 0.04)' },
  pdf: { from: '#FDA4AF', to: '#E11D48', fillFrom: 'rgba(251, 113, 133, 0.16)', fillTo: 'rgba(225, 29, 72, 0.04)' },
  spreadsheet: { from: '#86EFAC', to: '#059669', fillFrom: 'rgba(74, 222, 128, 0.16)', fillTo: 'rgba(5, 150, 105, 0.04)' },
  archive: { from: '#FDBA74', to: '#EA580C', fillFrom: 'rgba(251, 146, 60, 0.16)', fillTo: 'rgba(234, 88, 12, 0.04)' },
  code: { from: '#5EEAD4', to: '#0284C7', fillFrom: 'rgba(45, 212, 191, 0.16)', fillTo: 'rgba(2, 132, 199, 0.04)' },
  document: { from: '#93C5FD', to: '#1D4ED8', fillFrom: 'rgba(96, 165, 250, 0.16)', fillTo: 'rgba(29, 78, 216, 0.04)' },
  other: { from: '#CBD5E1', to: '#475569', fillFrom: 'rgba(148, 163, 184, 0.16)', fillTo: 'rgba(71, 85, 105, 0.04)' },
};

export function FileIcon({ item, size = 'md', showThumbnail = false, shareToken }: FileIconProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const uid = useId().replace(/:/g, '');

  const iconClass =
    size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-10 h-10' : 'w-5 h-5';

  const renderDefs = (key: string) => {
    const palette = CATEGORY_GRADIENTS[key] ?? CATEGORY_GRADIENTS.other;
    const strokeId = `icon-stroke-${uid}`;
    const fillId = `icon-fill-${uid}`;
    return {
      stroke: `url(#${strokeId})`,
      fill: palette.fillFrom ? `url(#${fillId})` : 'none',
      defs: (
        <defs>
          <linearGradient id={strokeId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.from} />
            <stop offset="100%" stopColor={palette.to} />
          </linearGradient>
          {palette.fillFrom && (
            <linearGradient id={fillId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.fillFrom} />
              <stop offset="100%" stopColor={palette.fillTo} />
            </linearGradient>
          )}
        </defs>
      ),
    };
  };

  if (item.itemType === 'folder') {
    const { stroke, fill, defs } = renderDefs('folder');
    return (
      <Folder
        className={`${iconClass} shrink-0`}
        stroke={stroke}
        fill={fill}
        strokeWidth={1.75}
      >
        {defs}
      </Folder>
    );
  }

  const file = item as FileItem;
  if (showThumbnail && isImagePreviewable(file) && !imgFailed) {
    return (
      <div className="w-full h-full flex items-center justify-center overflow-hidden rounded-lg bg-[#0D1117]">
        <img
          src={getFilePreviewUrl(file.id, shareToken)}
          alt={file.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const category = getFileCategory(item);
  const { stroke, fill, defs } = renderDefs(category);

  switch (category) {
    case 'image':
      return (
        <ImageIcon className={`${iconClass} shrink-0`} stroke={stroke} fill={fill} strokeWidth={1.75}>
          {defs}
        </ImageIcon>
      );
    case 'video':
      return (
        <FileVideo className={`${iconClass} shrink-0`} stroke={stroke} fill={fill} strokeWidth={1.75}>
          {defs}
        </FileVideo>
      );
    case 'audio':
      return (
        <FileAudio className={`${iconClass} shrink-0`} stroke={stroke} fill={fill} strokeWidth={1.75}>
          {defs}
        </FileAudio>
      );
    case 'pdf':
      return (
        <FileText className={`${iconClass} shrink-0`} stroke={stroke} fill={fill} strokeWidth={1.75}>
          {defs}
        </FileText>
      );
    case 'spreadsheet':
      return (
        <FileSpreadsheet className={`${iconClass} shrink-0`} stroke={stroke} fill={fill} strokeWidth={1.75}>
          {defs}
        </FileSpreadsheet>
      );
    case 'archive':
      return (
        <FileArchive className={`${iconClass} shrink-0`} stroke={stroke} fill={fill} strokeWidth={1.75}>
          {defs}
        </FileArchive>
      );
    case 'code':
      return (
        <FileCode2 className={`${iconClass} shrink-0`} stroke={stroke} fill={fill} strokeWidth={1.75}>
          {defs}
        </FileCode2>
      );
    case 'document':
      return (
        <FileText className={`${iconClass} shrink-0`} stroke={stroke} fill={fill} strokeWidth={1.75}>
          {defs}
        </FileText>
      );
    default:
      return (
        <File className={`${iconClass} shrink-0`} stroke={stroke} fill={fill} strokeWidth={1.75}>
          {defs}
        </File>
      );
  }
}
