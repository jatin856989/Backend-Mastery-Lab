import { Component } from 'react'
export class ErrorBoundary extends Component {
  constructor(p) { super(p); this.state = { err: null } }
  static getDerivedStateFromError(err) { return { err } }
  render() {
    if (this.state.err) return <div className="viz"><h3>This lab hit an error</h3><pre className="code">{String(this.state.err)}</pre><button className="btn" onClick={() => this.setState({ err: null })}>Retry</button></div>
    return this.props.children
  }
}
