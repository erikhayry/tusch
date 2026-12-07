Feature: Cover

  @REQ-414-1
  Scenario: Adding a cover opens a progress dialog
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover
    Then I see the "Generating cover…" dialog with "portrait and landscape", a timer from "0:00", a progress bar and a "Cancel generation" button
    And no other loading bar or seconds counter shows

  @REQ-414-2
  Scenario: Creating a missing cover variant names that variant
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    When I create the landscape cover
    Then I see the "Generating cover…" dialog with "landscape"

  @REQ-414-3
  Scenario: The new cover shows when it is ready
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover and it finishes
    Then the dialog closes, the cover shows and focus is on the "Cover" heading

  @REQ-414-4
  Scenario: A failed cover shows the error
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover and it fails
    Then the dialog says "Couldn't generate the cover" and shows the error
    When I choose "Close"
    Then the dialog closes, focus is back on "Add Cover" and the comic still has no cover

  @REQ-414-5
  Scenario: Cancel generation keeps the comic without a cover
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover and cancel the generation
    Then the dialog closes, no error shows and the comic still has no cover, also after a reload

  @REQ-414-6
  Scenario: Leaving the comic page cancels the cover
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover and go back to my library
    Then I'm not asked to confirm, and when I open the comic again it has no cover

  @REQ-414-7
  Scenario: The dialog keeps focus and is announced once
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover
    Then Tab stays on "Cancel generation", Escape leaves the dialog open, and a screen reader hears "Generating cover. This can take a couple of minutes." once
