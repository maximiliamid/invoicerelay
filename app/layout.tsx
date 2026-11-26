import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'InvoiceRelay | Invoice workspace',description:'Issue invoices on Base Sepolia and track payment receipts recorded through Reactive Omni.'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
