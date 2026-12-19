import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { fetchAndDecompressZstd, getMimeTypeFromOriginalName } from '../utils/zstdHelper';
import { notify } from './ui/notify';

interface ZstdDocumentLinkProps {
  url: string;
  className?: string;
  children: React.ReactNode;
}

export default function ZstdDocumentLink({ url, className, children }: ZstdDocumentLinkProps) {
  const [loading, setLoading] = useState(false);

  const handleClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    
    // Check if the URL is a zstd compressed file
    // R2 storage URLs encode paths, so we look for .zst before query parameters
    const urlWithoutParams = url.split('?')[0];
    const isZstd = urlWithoutParams.endsWith('.zst') || url.includes('.zst?alt=media');
    
    if (!isZstd) {
      // Normal file, just open it
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }

    setLoading(true);
    try {
      // Extract filename from URL to guess original mime type
      const decodedUrl = decodeURIComponent(urlWithoutParams);
      const filename = decodedUrl.split('/').pop() || '';
      const mimeType = getMimeTypeFromOriginalName(filename);
      
      const objectUrl = await fetchAndDecompressZstd(url, mimeType);
      window.open(objectUrl, '_blank', 'noopener,noreferrer');
      
      // Clean up object URL after a delay (give browser time to open and read it)
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (error) {
      console.error('Failed to open document:', error);
      notify.error('We couldn\'t open document. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <a href={url} onClick={handleClick} className={className} rel="noreferrer">
      {loading ? <Loader2 className="w-3 h-3 animate-spin mr-1 inline" /> : null}
      {children}
    </a>
  );
}
