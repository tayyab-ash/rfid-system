import { FileDown } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { downloadFile } from '@/lib/api/download';

type ExportMenuProps = {
  /** The list in the API, such as "/cards". */
  path: string;
  /** Its filters and sorting. The file always has all pages. */
  params: object;
};

/** Saves a list as a file. Show it only to those with data.export. */
export function ExportMenu({ path, params }: ExportMenuProps) {
  const download = useMutation({
    mutationFn: (format: 'xlsx' | 'csv') =>
      downloadFile(`${path}/export/${format}`, { params: { ...params, page: undefined, pageSize: undefined } }),
  });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" disabled={download.isPending} />}>
        <FileDown /> {download.isPending ? 'Preparing…' : 'Export'}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onClick={() => download.mutate('xlsx')}>Excel file (.xlsx)</DropdownMenuItem>
        <DropdownMenuItem onClick={() => download.mutate('csv')}>CSV file (.csv)</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
