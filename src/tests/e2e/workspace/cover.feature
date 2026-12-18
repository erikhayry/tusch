Feature: The cover

  @REQ-011
  Scenario Outline: A cover can be generated with the variants the image format asks for
    Given I made a comic from the article "https://example.com/article"
    And it is "<format>" and has no cover
    When I ask for a new cover<and>
    Then <result>

    Examples:
      | format                 | and                                      | result                                                                      |
      | Portrait and landscape |                                          | a portrait and a landscape cover show                                       |
      | Landscape only         |                                          | only a landscape cover shows, and my library's card shows it                |
      | Portrait and landscape | , and the AI's first answer has no image | a portrait and a landscape cover show                                       |
      | Portrait and landscape | , and the landscape image fails          | only the portrait cover shows, with the error that the landscape one failed |
      | Portrait and landscape | , and no answer has an image             | a friendly error with details shows, and no cover or file is saved          |

  @REQ-012
  Scenario: A cover can be deleted
    Given I made a comic from the article "https://example.com/article"
    When I delete its whole cover
    Then the comic page shows no cover and offers "Add Cover"

  @REQ-225-6
  Scenario: Deleting the cover moves focus to "Add Cover"
    Given I made a comic from the article "https://example.com/article"
    When I delete the cover
    Then focus is on the "Add Cover" button

  @REQ-235-2
  Scenario: A comic without a cover shows its title in a plain frame
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I open my library
    Then its tile shows the comic's title in a plain frame the shape of a cover, with no picture

  @REQ-280-1
  Scenario Outline: The cover shows, creates and removes its variants
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    When I open its cover and <action>
    Then <result>

    Examples:
      | action                                                             | result                                                                                                    |
      | look at it                                                         | the "Portrait" tab shows the portrait cover, and the "Landscape" tab offers only "Create landscape cover" |
      | create the landscape cover                                         | both tabs show a cover, the portrait one is the same file as before, and no create button is left        |
      | create the landscape cover and remove the portrait version         | only the landscape cover is left, the portrait file is deleted, and "Delete Cover" applies               |
      | create the landscape cover after the portrait cover's file is gone | no landscape cover is made, and the page shows no error                                                   |
      | open it again after the portrait cover's file is gone              | the cover opens without an error                                                                          |

  @REQ-372-3 @slow
  Scenario: A comic's instructions reach every generation for it
    Given I made a comic with the instructions "Make it funny"
    When I later make a panel image, insert a panel and add a cover
    Then each request carries the comic's instructions, after my global instructions
    And a comic without instructions sends the same requests as before

  @REQ-413-1
  Scenario: Generate a new cover with instructions
    Given I made a comic from the article "https://example.com/article"
    When I generate a new cover with the instructions "Make it night"
    Then the comic page shows the new cover in place of the old one
    And my instructions "Make it night" were sent with the request

  @REQ-413-2
  Scenario: Send the current cover as reference
    Given I made a comic from the article "https://example.com/article"
    When I tick "Use current cover as reference" and generate a new cover
    Then the current cover was sent with the request as a reference

  @REQ-413-3
  Scenario: Restore the previous cover
    Given I made a comic from the article "https://example.com/article"
    And I generated a new cover
    When I restore the previous cover
    Then the comic page shows the cover it had before, with all its variants
    And it no longer offers to restore a previous cover

  @REQ-413-4
  Scenario: The previous cover can still be restored after a reload
    Given I made a comic from the article "https://example.com/article"
    And I generated a new cover
    When I reload the page
    Then it offers to restore the previous cover

  @REQ-413-5
  Scenario: Only the cover just before the latest one is kept
    Given I made a comic from the article "https://example.com/article"
    And I generated a new cover twice
    When I restore the previous cover
    Then the comic page shows the cover from the first time I generated one
    And it no longer offers to restore a previous cover

  @REQ-413-6
  Scenario: A cover that was never replaced has nothing to restore
    Given I made a comic from the article "https://example.com/article"
    Then it offers to generate a new cover
    And it doesn't offer to restore a previous cover

  @REQ-413-7
  Scenario: Deleting the cover drops the previous one
    Given I made a comic from the article "https://example.com/article"
    And I generated a new cover
    When I delete the cover
    Then it offers "Add Cover" and nothing to restore

  @REQ-413-8
  Scenario: Focus moves to "Generate new cover" after a restore
    Given I made a comic from the article "https://example.com/article"
    And I generated a new cover
    When I restore the previous cover
    Then the "Generate new cover" button has keyboard focus

  @REQ-413-9
  Scenario: A cover missing a variant offers both forms
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    Then it offers "Create landscape cover" and "Generate new cover"

  @REQ-414-1
  Scenario: Adding a cover shows the activity card
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover
    Then an activity card on the cover says "Generating cover", "portrait", with a timer from "0:00" and a "Cancel generation" button
    And no other loading bar or seconds counter shows

  @REQ-414-2
  Scenario: Creating a missing cover variant names that variant
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    When I create the landscape cover
    Then the activity card on the cover says "Generating cover" and "landscape"

  @REQ-414-3
  Scenario: The new cover shows when it is ready
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover and it finishes
    Then the card gives way to the cover, and focus is on the new cover

  @REQ-414-4
  Scenario: A failed cover shows the error
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover and it fails
    Then the activity card says "Couldn't generate the cover" and shows the error
    When I choose "Close"
    Then the card closes, focus is back on "Add Cover" and the comic still has no cover

  @REQ-414-5
  Scenario: Cancel generation keeps the comic without a cover
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover and cancel the generation
    Then the card closes, no error shows and the comic still has no cover, also after a reload

  @REQ-414-6
  Scenario: Leaving the comic page cancels the cover
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover and go back to my library
    Then I'm not asked to confirm, and when I open the comic again it has no cover

  @REQ-414-7
  Scenario: The card takes focus without trapping it, and is announced once
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover
    Then focus is on "Cancel generation" in the card, Tab can leave the card, and a screen reader hears "Generating cover. This can take a couple of minutes." once

  @REQ-423-3
  Scenario: The cover leaves room for the title
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover and it finishes
    Then the cover request asks to keep the top-left corner free of faces, heads and key action, with only background there

  @REQ-584-8
  Scenario: An uploaded cover replaces the cover and the old one can be restored
    Given I made a comic from the article "https://example.com/article"
    When I upload a 300 by 400 PNG image as the cover
    Then the comic page shows my image as the portrait cover, described by the comic's title
    When I restore the previous cover
    Then the comic page shows the cover it had before, with all its variants
