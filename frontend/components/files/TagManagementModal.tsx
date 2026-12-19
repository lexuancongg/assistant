import React, { useState, useEffect } from 'react';
import { X, Plus, Loader2 } from 'lucide-react';
import fileManagementService, { FileItemDto } from '@/services/files/fileManagementService';
import toast from 'react-hot-toast';

export const getTagColorClass = (_tag: string): string => {
    return 'bg-[#F0F4F9] text-[#444746] border-[#E0E2E0] hover:bg-[#E9EEF6]';
};

export const SUGGESTED_TAGS = [
    'Hợp đồng',
    'Pháp lý',
    'Bảo mật',
    'Nhân sự',
    'CV',
    'Tài chính',
    'Thuế',
    'Công nghệ',
    'Kiến trúc AI',
    'RAG',
    'Nội quy',
    'Kỹ thuật'
];

interface TagManagementModalProps {
    isOpen: boolean;
    file: FileItemDto | null;
    onClose: () => void;
    onSuccess: (updatedFile: FileItemDto) => void;
}

export default function TagManagementModal({
    isOpen,
    file,
    onClose,
    onSuccess
}: TagManagementModalProps) {
    const [tags, setTags] = useState<string[]>([]);
    const [inputVal, setInputVal] = useState('');
    const [saving, setSaving] = useState(false);
    const [availableTags, setAvailableTags] = useState<string[]>(SUGGESTED_TAGS);

    useEffect(() => {
        if (file) {
            setTags(file.tags ? [...file.tags] : []);
        } else {
            setTags([]);
        }
        setInputVal('');

        if (isOpen) {
            fileManagementService.getAllTags().then((dbTags) => {
                if (dbTags && dbTags.length > 0) {
                    const combined = Array.from(new Set([...dbTags, ...SUGGESTED_TAGS]));
                    setAvailableTags(combined);
                }
            });
        }
    }, [file, isOpen]);

    if (!isOpen || !file) return null;

    const handleAddTag = (tagToAdd: string) => {
        const trimmed = tagToAdd.trim().replace(/^#+/, '');
        if (!trimmed) return;
        if (tags.some(t => t.toLowerCase() === trimmed.toLowerCase())) {
            toast('Nhãn này đã tồn tại trên tài liệu', { icon: 'ℹ️' });
            return;
        }
        setTags([...tags, trimmed]);
        setInputVal('');
    };

    const handleRemoveTag = (tagToRemove: string) => {
        setTags(tags.filter(t => t !== tagToRemove));
    };

    const handleSave = async () => {
        try {
            setSaving(true);
            const updated = await fileManagementService.updateFileTags(file.id, tags);
            toast.success('Cập nhật nhãn tài liệu thành công!');
            onSuccess(updated);
            onClose();
        } catch (error) {
            console.error('Lỗi cập nhật tags:', error);
            toast.error('Không thể cập nhật nhãn. Vui lòng thử lại.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 animate-in fade-in duration-150" onClick={onClose}>
            <div className="bg-white dark:bg-[#1E1F20] rounded-3xl shadow-2xl w-full max-w-md overflow-hidden border border-[#E0E2E0] dark:border-neutral-800 flex flex-col" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="px-6 pt-5 pb-2 flex items-start justify-between">
                    <div className="min-w-0 pr-3">
                        <h3 className="text-[20px] font-normal text-[#1F1F1F] dark:text-[#E3E3E3]">
                            Quản lý nhãn
                        </h3>
                        <p className="text-[12.5px] text-[#747775] truncate mt-0.5" title={file.name}>
                            {file.name}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-[#444746] hover:bg-[#F0F4F9] dark:hover:bg-neutral-800 p-1.5 rounded-full transition-colors cursor-pointer"
                        aria-label="Đóng"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="px-6 py-3 space-y-4">
                    {/* Input thêm tag */}
                    <div>
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <input
                                    type="text"
                                    value={inputVal}
                                    onChange={(e) => setInputVal(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddTag(inputVal);
                                        }
                                    }}
                                    placeholder="Nhập tên nhãn..."
                                    className="w-full px-3.5 py-2 text-[13px] font-normal placeholder:font-normal placeholder:text-[#747775] border border-[#DADCE0] dark:border-neutral-700 rounded-xl focus:outline-none focus:border-[#0B57D0] transition-colors bg-transparent text-[#1F1F1F] dark:text-[#E3E3E3]"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => handleAddTag(inputVal)}
                                disabled={!inputVal.trim()}
                                className="px-4 py-2 bg-[#F0F4F9] dark:bg-neutral-800 hover:bg-[#E9EEF6] dark:hover:bg-neutral-700 disabled:opacity-40 text-[#1F1F1F] dark:text-[#E3E3E3] rounded-full text-[13px] font-normal flex items-center gap-1 transition-colors cursor-pointer"
                            >
                                <Plus className="w-3.5 h-3.5" /> Thêm
                            </button>
                        </div>
                    </div>

                    {/* Danh sách tag hiện tại */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[12.5px] font-normal text-[#444746]">
                                Nhãn hiện tại ({tags.length})
                            </span>
                            {tags.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setTags([])}
                                    className="text-[12px] text-[#747775] hover:text-[#1F1F1F] transition-colors cursor-pointer"
                                >
                                    Xóa tất cả
                                </button>
                            )}
                        </div>

                        {tags.length === 0 ? (
                            <div className="py-4 px-3 text-center border border-dashed border-[#DADCE0] rounded-2xl text-[12.5px] text-[#747775] bg-[#F8FAFD]">
                                Chưa có nhãn nào
                            </div>
                        ) : (
                            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto py-0.5">
                                {tags.map((tag) => (
                                    <span
                                        key={tag}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-normal bg-[#EDF2FA] dark:bg-slate-800 text-[#1F1F1F] dark:text-slate-200"
                                    >
                                        {tag}
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveTag(tag)}
                                            className="p-0.5 hover:bg-black/10 dark:hover:bg-white/10 rounded transition-colors cursor-pointer"
                                            title="Xóa nhãn"
                                        >
                                            <X className="w-3 h-3" />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Nhãn gợi ý */}
                    {availableTags.some((sTag) => !tags.some((t) => t.toLowerCase() === sTag.toLowerCase())) && (
                        <div>
                            <span className="block text-[12px] font-normal text-[#747775] dark:text-[#9AA0A6] mb-2">
                                Gợi ý
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                                {availableTags
                                    .filter((sTag) => !tags.some((t) => t.toLowerCase() === sTag.toLowerCase()))
                                    .slice(0, 6)
                                    .map((sTag) => (
                                        <button
                                            key={sTag}
                                            type="button"
                                            onClick={() => handleAddTag(sTag)}
                                            className="text-[12px] px-2.5 py-1 rounded-lg bg-[#F0F4F9] dark:bg-neutral-800 hover:bg-[#E9EEF6] dark:hover:bg-neutral-700 text-[#444746] dark:text-[#C4C7C5] transition-colors font-normal cursor-pointer"
                                        >
                                            {sTag}
                                        </button>
                                    ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="px-4 py-2 text-[13px] font-normal text-[#0B57D0] dark:text-[#A8C7FA] hover:bg-[#EDF2FA] dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
                    >
                        Hủy
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving}
                        className="px-5 py-2 bg-[#0B57D0] hover:bg-[#0842A0] text-white rounded-full text-[13px] font-normal flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                        {saving ? (
                            <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang lưu...
                            </>
                        ) : (
                            <span>Xong</span>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}