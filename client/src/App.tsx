import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import DailyView from "./components/DailyView";
import "./App.css";

function Navigation() {
	const location = useLocation();

	return (
		<nav className="bg-white border-b border-gray-200 sticky top-0 z-50 shadow-sm">
			<div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
				<div className="flex justify-between h-16">
					<div className="flex">
						<div className="flex-shrink-0 flex items-center">
							<img src="/favicon.svg" alt="" className="w-7 h-7 rounded-lg mr-2.5 shadow-xs" />
							<span className="text-xl font-extrabold text-blue-900 tracking-tight">
								MATRIX<span className="text-gray-500 font-medium ml-1">HUB</span>
							</span>
						</div>
						<div className="ml-6 sm:ml-10 flex space-x-8">
							<Link
								to="/"
								className={`inline-flex items-center px-1 pt-1 border-b-2 text-sm font-semibold transition-colors duration-200 ${
									location.pathname === "/" || location.pathname.startsWith("/news")
										? "border-blue-600 text-gray-900"
										: "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
								}`}
							>
								Keyword News
							</Link>
						</div>
					</div>
				</div>
			</div>
		</nav>
	);
}

function App() {
	return (
		<BrowserRouter>
			<div className="min-h-screen bg-gray-50 text-gray-900 font-sans flex flex-col">
				<Navigation />
				<main className="flex-1 w-full relative">
					<Routes>
						<Route path="/" element={<DailyView />} />
						<Route path="/news" element={<DailyView />} />
						<Route path="*" element={<Navigate to="/" replace />} />
					</Routes>
				</main>
			</div>
		</BrowserRouter>
	);
}

export default App;
