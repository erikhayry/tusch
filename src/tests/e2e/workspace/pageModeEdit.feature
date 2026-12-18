Feature: Editing a page on its canvas

  Page edit mode draws one page as readers see it. Its text, its images and its empty slots are
  changed there too (docs/v2/ux-proposal.md, "Page edit mode").

  @REQ-720-1
  Scenario: A caption on the canvas is edited in place
    Given I made a comic from the article "https://example.com/article"
    When I open page 1 in page edit mode
    And I press panel 1's first caption on the canvas, type "The harbour wakes." and press Enter
    Then the canvas shows "The harbour wakes." as panel 1's first caption, with focus on it
    And panel 1's first caption is still "The harbour wakes." after a reload

  @REQ-720-2
  Scenario: The inspector lists the picked panel's text as editable lines
    Given I made a comic from the article "https://example.com/article"
    When I open page 1 in page edit mode and pick panel 1 on the canvas
    And I edit line 1 in the inspector to "Over here!"
    Then the canvas shows "Over here!" as panel 1's first line

  @REQ-720-3
  Scenario: The picked panel's image is made from the drawer under the canvas
    Given I made a comic from the article "https://example.com/article"
    When I open page 1 in page edit mode and pick panel 1 on the canvas
    And I make its image from the drawer under the canvas
    Then panel 1 on the canvas shows its new image

  @REQ-738-1
  Scenario: An image made in page edit mode keeps being made while I go back to the storyboard
    Given I made a comic from the article "https://example.com/article"
    When I open page 1 in page edit mode, pick panel 1 on the canvas and start its image while the AI is still working
    And I go back to the storyboard
    Then the request is still running, and the storyboard marks panel 1 as being drawn
    When I open page 1 in page edit mode and pick panel 1 on the canvas
    Then the drawer under the canvas still shows panel 1's image being made
    When the AI answers
    Then panel 1 on the canvas shows its new image

  @REQ-720-4
  Scenario: "Add panel here" writes a new panel into the empty slot
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    When I open page 1 in page edit mode
    And I press "Add panel here" in slot 2 and add the panel
    Then the new panel fills slot 2 on the canvas, with focus on it
    When I go back to the storyboard
    Then page 1 holds panel 1 and the new panel

  @REQ-720-5
  Scenario: "Move a panel here" moves one of the comic's panels into the empty slot
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side" and saved the pages
    When I open page 1 in page edit mode
    And I move panel 2 into slot 2 with "Move a panel here"
    Then panel 2 fills slot 2 on the canvas, with focus on it
    When I go back to the storyboard
    Then page 1 holds the panels that were 1 and 2

  @REQ-721-1
  Scenario: Delete an empty page in page edit mode
    Given I made a comic with 3 panels from the article "https://example.com/article"
    And I moved panel 3 to "Page 1, not in comic"
    When I open page 3 in page edit mode
    And I delete the page and confirm
    Then the storyboard opens with focus on "Add page"
    And the comic has 2 pages

  @REQ-721-2
  Scenario: A page that holds panels can't be deleted in page edit mode
    Given I made a comic from the article "https://example.com/article"
    When I open page 1 in page edit mode
    Then "Delete page" is disabled

  @REQ-721-3
  Scenario: On a phone, the page strip is Previous and Next
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I open page 2 in page edit mode on a phone
    Then it says "Page 2 of 3" between "Previous page" and "Next page"
    When I follow "Next page"
    Then page 3 is open in page edit mode, with no "Next page"

  @REQ-721-4
  Scenario: On a phone, a picked panel's inspector is a sheet that gives focus back
    Given I made a comic from the article "https://example.com/article"
    When I open page 1 in page edit mode on a phone and pick panel 1 on the canvas
    Then the inspector is a sheet along the bottom of the screen
    When I close the inspector sheet
    Then focus is back on panel 1 on the canvas
