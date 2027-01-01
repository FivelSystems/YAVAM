// Package jobs runs long work, such as copying packages, one job after another,
// and tells whoever started a job how it is going.
package jobs

import (
	"context"
	"errors"
	"slices"
	"strconv"
	"sync"
	"time"

	"yavam/pkg/utils"
)

// Host owns the jobs started at the computer itself. Sessions of other devices
// have ids of their own, which are never empty.
const Host = ""

// Lane says what a job has to wait for. Jobs of one lane run one at a time.
type Lane string

const (
	Disk   Lane = "disk"
	Online Lane = "online"
)

type State string

const (
	Waiting  State = "waiting"
	Running  State = "running"
	Stopping State = "stopping"
	Ended    State = "ended"
)

const (
	maxEndedKept = 12
	noticeDelay  = 150 * time.Millisecond
)

var ErrNoJob = errors.New("this job does not exist any more")

// Item is one file of a job.
type Item struct {
	Name string // shown to people
	Key  string // the package file, so that the interface can show its picture
	Size int64
	// Changes is the package file that is different afterwards, if any.
	Changes string

	// Run does the work. It leaves nothing half done when it fails or ctx ends, and
	// reports the bytes it has dealt with.
	Run func(ctx context.Context, progress func(bytes int64)) error
}

// Plan describes a job before it starts.
type Plan struct {
	Owner string
	Kind  string
	// Subject is what the whole job is about, such as the name of a library.
	Subject string
	Lane    Lane
	Items   []Item
	// Sources are libraries the job reads, Targets those it changes. None of them
	// can be removed meanwhile.
	Sources []string
	Targets []string
	// OnEnd runs after the last item of every run, whatever came out of it.
	OnEnd func(finished []Item)
}

// Failure is one item that could not be done.
type Failure struct {
	Name    string  `json:"name"`
	Key     string  `json:"key"`
	Trouble Trouble `json:"trouble"`
}

// Status is what people see of a job.
type Status struct {
	ID        string    `json:"id"`
	Kind      string    `json:"kind"`
	Subject   string    `json:"subject"`
	State     State     `json:"state"`
	IsStopped bool      `json:"isStopped"`
	Total     int       `json:"total"`
	Finished  int       `json:"finished"`
	Failures  []Failure `json:"failures"`
	Current   string    `json:"current"`
	Bytes     int64     `json:"bytes"`
	BytesDone int64     `json:"bytesDone"`
	StartedAt int64     `json:"startedAt"` // Unix milliseconds; 0 before it starts
	// Downloads names the files an unfinished online job still has to get.
	Downloads []string `json:"downloads,omitempty"`
}

type job struct {
	Plan
	status   Status
	finished map[int]bool
	cancel   context.CancelFunc
}

// Queue holds the jobs of everyone. Its zero value is not usable; see NewQueue.
type Queue struct {
	mu       sync.Mutex
	jobs     []*job
	busy     map[Lane]bool
	lastID   int
	isClosed bool
	running  sync.WaitGroup

	onChange func(owner string)
	notices  map[string]*time.Timer
}

// NewQueue creates a queue. onChange is called, not too often, after the jobs of
// an owner changed.
func NewQueue(onChange func(owner string)) *Queue {
	return &Queue{busy: make(map[Lane]bool), notices: make(map[string]*time.Timer), onChange: onChange}
}

// Start adds a job and returns its id.
func (q *Queue) Start(plan Plan) string {
	q.mu.Lock()
	defer q.mu.Unlock()
	q.lastID++
	added := &job{Plan: plan, finished: make(map[int]bool), status: Status{
		ID: strconv.Itoa(q.lastID), Kind: plan.Kind, Subject: plan.Subject,
		State: Waiting, Total: len(plan.Items), Failures: []Failure{},
	}}
	for _, item := range plan.Items {
		added.status.Bytes += item.Size
	}
	q.jobs = append(q.jobs, added)
	q.forgetOldest(plan.Owner)
	q.startWaiting()
	q.announce(plan.Owner)
	return added.status.ID
}

func (q *Queue) forgetOldest(owner string) {
	ended := 0
	for i := len(q.jobs) - 1; i >= 0; i-- {
		if q.jobs[i].Owner != owner || q.jobs[i].status.State != Ended {
			continue
		}
		ended++
		if ended > maxEndedKept {
			q.jobs = slices.Delete(q.jobs, i, i+1)
		}
	}
}

// startWaiting starts the next job of every lane that has nothing to do. The
// caller holds the lock.
func (q *Queue) startWaiting() {
	if q.isClosed {
		return
	}
	for _, next := range q.jobs {
		if next.status.State != Waiting || q.busy[next.Lane] {
			continue
		}
		q.busy[next.Lane] = true
		ctx, cancel := context.WithCancel(context.Background())
		next.cancel = cancel
		next.status.State = Running
		next.status.StartedAt = time.Now().UnixMilli()
		q.running.Add(1)
		go q.run(ctx, next)
	}
}

func (q *Queue) run(ctx context.Context, current *job) {
	defer q.running.Done()
	defer current.cancel()

	var done []Item
	var bytesBefore int64
	for index := range current.finished {
		bytesBefore += current.Items[index].Size
	}
	for index, item := range current.Items {
		if current.finished[index] {
			continue
		}
		if ctx.Err() != nil {
			break
		}
		q.change(current, func(status *Status) { status.Current, status.BytesDone = item.Name, bytesBefore })
		err := item.Run(ctx, func(bytes int64) {
			q.change(current, func(status *Status) { status.BytesDone = bytesBefore + min(bytes, item.Size) })
		})
		if err != nil && ctx.Err() != nil {
			break
		}
		bytesBefore += item.Size
		if err == nil {
			done = append(done, item)
			q.change(current, func(status *Status) {
				current.finished[index] = true
				status.Finished++
				status.BytesDone = bytesBefore
			})
			continue
		}
		trouble := TroubleOf(err)
		q.change(current, func(status *Status) {
			status.Failures = append(slices.Clone(status.Failures), Failure{Name: item.Name, Key: item.Key, Trouble: trouble})
		})
		if trouble.endsJob() {
			break
		}
	}

	if current.OnEnd != nil {
		current.OnEnd(done)
	}
	q.mu.Lock()
	defer q.mu.Unlock()
	current.status.State, current.status.Current = Ended, ""
	q.busy[current.Lane] = false
	q.startWaiting()
	q.announce(current.Owner)
}

func (q *Queue) change(target *job, edit func(status *Status)) {
	q.mu.Lock()
	defer q.mu.Unlock()
	edit(&target.status)
	q.announce(target.Owner)
}

// announce gathers changes that follow each other closely. The caller holds the lock.
func (q *Queue) announce(owner string) {
	if q.onChange == nil || q.notices[owner] != nil {
		return
	}
	q.notices[owner] = time.AfterFunc(noticeDelay, func() {
		q.mu.Lock()
		delete(q.notices, owner)
		q.mu.Unlock()
		q.onChange(owner)
	})
}

// find returns a job only to its owner. The caller holds the lock.
func (q *Queue) find(owner, id string) (*job, error) {
	for _, candidate := range q.jobs {
		if candidate.status.ID == id && candidate.Owner == owner {
			return candidate, nil
		}
	}
	return nil, ErrNoJob
}

// Stop ends a job. What it finished stays; the file in the works is undone.
func (q *Queue) Stop(owner, id string) error {
	q.mu.Lock()
	defer q.mu.Unlock()
	target, err := q.find(owner, id)
	if err != nil {
		return err
	}
	switch target.status.State {
	case Waiting:
		target.status.State, target.status.IsStopped = Ended, true
	case Running:
		target.status.State, target.status.IsStopped = Stopping, true
		target.cancel()
	}
	q.announce(owner)
	return nil
}

// Continue takes up an ended job with everything it did not finish.
func (q *Queue) Continue(owner, id string) error {
	q.mu.Lock()
	defer q.mu.Unlock()
	target, err := q.find(owner, id)
	if err != nil {
		return err
	}
	if target.status.State != Ended || len(target.finished) == len(target.Items) {
		return nil
	}
	target.status.State, target.status.IsStopped = Waiting, false
	target.status.Failures = []Failure{}
	target.status.StartedAt, target.status.BytesDone = 0, 0
	q.jobs = append(slices.DeleteFunc(q.jobs, func(j *job) bool { return j == target }), target)
	q.startWaiting()
	q.announce(owner)
	return nil
}

// Dismiss forgets an ended job.
func (q *Queue) Dismiss(owner, id string) {
	q.mu.Lock()
	defer q.mu.Unlock()
	q.jobs = slices.DeleteFunc(q.jobs, func(j *job) bool {
		return j.Owner == owner && j.status.ID == id && j.status.State == Ended
	})
	q.announce(owner)
}

// List returns the jobs of one owner, oldest first.
func (q *Queue) List(owner string) []Status {
	q.mu.Lock()
	defer q.mu.Unlock()
	list := []Status{}
	for _, candidate := range q.jobs {
		if candidate.Owner == owner {
			status := candidate.status
			status.Downloads = candidate.downloads()
			list = append(list, status)
		}
	}
	return list
}

func (j *job) downloads() []string {
	if j.Lane != Online || j.status.State == Ended {
		return nil
	}
	var names []string
	for index, item := range j.Items {
		if !j.finished[index] {
			names = append(names, item.Name)
		}
	}
	return names
}

// Unfinished returns the jobs of everyone that are waiting or running.
func (q *Queue) Unfinished() []Status {
	q.mu.Lock()
	defer q.mu.Unlock()
	list := []Status{}
	for _, candidate := range q.jobs {
		if candidate.status.State != Ended {
			list = append(list, candidate.status)
		}
	}
	return list
}

// ErrWorking refuses what would cut off unfinished jobs.
var ErrWorking = errors.New("other work is still running: wait until it is done, or stop it first")

// Idle returns ErrWorking while any job, of this computer or another device, is unfinished.
func (q *Queue) Idle() error {
	if len(q.Unfinished()) > 0 {
		return ErrWorking
	}
	return nil
}

// Uses reports whether an unfinished job works with the library.
func (q *Queue) Uses(libraryPath string) bool {
	q.mu.Lock()
	defer q.mu.Unlock()
	return slices.ContainsFunc(q.jobs, func(j *job) bool {
		return j.status.State != Ended && j.uses(libraryPath)
	})
}

func (j *job) uses(libraryPath string) bool {
	isIt := func(path string) bool { return utils.CanonPath(path) == utils.CanonPath(libraryPath) }
	return slices.ContainsFunc(j.Sources, isIt) || slices.ContainsFunc(j.Targets, isIt)
}

// LibrariesOf returns the libraries a job reads and those it changes.
func (q *Queue) LibrariesOf(owner, id string) (sources, targets []string, err error) {
	q.mu.Lock()
	defer q.mu.Unlock()
	found, err := q.find(owner, id)
	if err != nil {
		return nil, nil, err
	}
	return slices.Clone(found.Sources), slices.Clone(found.Targets), nil
}

// StopDevicesIn stops what other devices do in a library, for when its owner
// takes their permission away.
func (q *Queue) StopDevicesIn(libraryPath string) {
	q.mu.Lock()
	affected := make(map[string]string)
	for _, candidate := range q.jobs {
		if candidate.Owner != Host && candidate.status.State != Ended && candidate.uses(libraryPath) {
			affected[candidate.status.ID] = candidate.Owner
		}
	}
	q.mu.Unlock()
	for id, owner := range affected {
		_ = q.Stop(owner, id)
	}
}

// StopOwner stops every job of a device that was signed out.
func (q *Queue) StopOwner(owner string) {
	for _, status := range q.List(owner) {
		if status.State != Ended {
			_ = q.Stop(owner, status.ID)
		}
	}
}

// Close stops everything and waits until no file is left half done.
func (q *Queue) Close() {
	q.mu.Lock()
	q.isClosed = true
	for _, unfinished := range q.jobs {
		if unfinished.status.State == Running {
			unfinished.status.State, unfinished.status.IsStopped = Stopping, true
			unfinished.cancel()
		}
	}
	q.mu.Unlock()
	q.running.Wait()
}
