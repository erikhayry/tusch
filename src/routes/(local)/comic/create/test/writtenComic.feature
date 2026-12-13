Feature: Writing a comic myself

  @REQ-494-1
  Scenario: "Write it yourself" asks only for a title, a style and an image format
    When I open the "Create New Comic" page and choose "Write it yourself"
    Then the form shows "Title", the comic style and the image format
    And it has no URL, story, number of panels or instructions field, and no "Needs an OpenAI key" note

  @REQ-494-2
  Scenario: A written comic starts empty, without the AI
    Given I have not saved an OpenAI key
    When I write a comic myself titled "The Lost Map" in the "Noir" style with "Portrait" images
    Then its comic page opens with the title "The Lost Map", "No panels yet." and no characters
    And my library lists "The Lost Map"

  @REQ-494-3
  Scenario: A written comic needs a title
    When I choose "Write it yourself", leave "Title" empty and press "Create comic"
    Then "Title" says "Enter a title" and no comic is made
